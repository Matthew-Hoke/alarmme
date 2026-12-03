// Run: node test/e2e/flow.mjs
// Drives the real alarmMe in headless Microsoft Edge (Chrome DevTools Protocol, no extra packages):
//   1. set up a semester and two classes; Week, Clock setup and Today follow from them
//   2. Try it now -> rings -> "I'm up" -> type check -> done (practice run)
//   3. the local server is switched off, the page reloads: the offline cache must start the app
//   4. wake link (what the Shortcut opens), still offline: a break day stays quiet; a normal day rings
//      until the type check passes; a backup alarm right after says "already up"
// Weather: Open-Meteo is answered by test/e2e/fakewx.mjs inside Edge, so nothing goes online.
// Edge's profile lives in test/e2e/.edge-profile (git-ignored) and is deleted after each run.
import { spawn } from 'node:child_process';
import { existsSync, readFileSync, rmSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve } from './serve.mjs';
import { fakeWeather, NO_WEATHER_NET } from './fakewx.mjs';
import { suite } from '../lib/t.mjs';

const { check, ok, done } = suite('flow');
const HERE = dirname(fileURLToPath(import.meta.url));
const SHELL = /const SHELL = '([^']+)'/.exec(readFileSync(join(HERE, '..', '..', 'sw.js'), 'utf8'))[1]; // the offline cache's current name
const PROFILE = join(HERE, '.edge-profile');
const EDGE = ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe'].find((p) => existsSync(p));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
if (!EDGE) { console.log('Microsoft Edge not found; skipping the browser test.'); process.exit(0); }

function connect(url) {
  const ws = new WebSocket(url);
  let id = 0;
  const waiting = new Map(), listeners = [];
  ws.onmessage = (m) => {
    const msg = JSON.parse(m.data);
    if (msg.id && waiting.has(msg.id)) { const w = waiting.get(msg.id); waiting.delete(msg.id); msg.error ? w.no(new Error(msg.error.message)) : w.ok(msg.result); }
    else for (const l of listeners) l(msg);
  };
  return new Promise((ok2, no) => {
    ws.onerror = () => no(new Error('could not connect to Edge'));
    ws.onopen = () => ok2({
      send: (method, params = {}) => new Promise((a, b) => { const i = ++id; waiting.set(i, { ok: a, no: b }); ws.send(JSON.stringify({ id: i, method, params })); }),
      on: (fn) => listeners.push(fn),
      close: () => ws.close(),
    });
  });
}

const server = await serve(0);
const BASE = `http://127.0.0.1:${server.address().port}/`;
rmSync(PROFILE, { recursive: true, force: true });
mkdirSync(PROFILE, { recursive: true });
const edge = spawn(EDGE, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${PROFILE}`, '--no-first-run', '--no-default-browser-check',
  '--autoplay-policy=no-user-gesture-required', '--mute-audio', '--disable-extensions', '--window-size=390,844', NO_WEATHER_NET, BASE], { stdio: 'ignore' });

let page, cleanup = async () => {};
try {
  let port = 0;
  for (let i = 0; i < 100 && !port; i++) { await sleep(100); try { port = Number(readFileSync(join(PROFILE, 'DevToolsActivePort'), 'utf8').split('\n')[0]); } catch {} }
  if (!port) throw new Error('Edge did not start');
  let target;
  for (let i = 0; i < 50 && !target; i++) { await sleep(100); try { target = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((t) => t.type === 'page' && t.url.startsWith(BASE)); } catch {} }
  if (!target) throw new Error('no alarmMe page in Edge');
  const browser = await connect((await (await fetch(`http://127.0.0.1:${port}/json/version`)).json()).webSocketDebuggerUrl);
  page = await connect(target.webSocketDebuggerUrl);
  cleanup = async () => { try { await browser.send('Browser.close'); } catch {} browser.close(); };

  const errors = [];
  page.on((m) => {
    if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
    if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error' && !/favicon/.test(m.params.entry.url || '')) errors.push(m.params.entry.text);
  });
  await page.send('Runtime.enable'); await page.send('Log.enable'); await page.send('Page.enable');
  const asked = await fakeWeather(page); // every Open-Meteo address the app asked for
  await browser.send('Browser.grantPermissions', { origin: BASE.slice(0, -1), permissions: ['geolocation', 'sensors'] }); // sensors: the walk check (a script's click isn't a tap)
  await page.send('Emulation.setGeolocationOverride', { latitude: 39.78, longitude: -89.66, accuracy: 30 });

  const js = async (expr) => {
    const r = await page.send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(`${expr.slice(0, 60)}… threw ${r.exceptionDetails.exception?.description || r.exceptionDetails.text}`);
    return r.result.value;
  };
  const until = async (expr, ms, what) => {
    const t0 = Date.now();
    while (Date.now() - t0 < ms) { try { if (await js(expr)) return true; } catch {} await sleep(150); }
    throw new Error(`timed out waiting for ${what}`);
  };
  const visible = (id) => `!document.getElementById('${id}').classList.contains('hidden')`;
  const text = (id) => js(`document.getElementById('${id}').textContent`);
  const type = (id, v) => js(`(() => { const e = document.getElementById('${id}'); e.value = ${JSON.stringify(v)}; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); })()`);
  const click = (sel) => js(`document.querySelector(${JSON.stringify(sel)}).click()`);
  const tabTo = (t) => click(`#tabbar [data-tab="${t}"]`);
  const pickDay = (label) => js(`[...document.querySelectorAll('#classDays button')].find((b) => b.textContent === ${JSON.stringify(label)}).click()`);
  const weekInput = (i) => js(`document.querySelectorAll('#weekRows input')[${i}].value`);
  const key = (days) => js(`(() => { const d = new Date(); d.setDate(d.getDate() + ${days}); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); })()`);
  const today = await key(0);
  // Biology meets two days from now, so today is always a Calc II-only day, whatever day the test runs.
  const SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const bio = ((await js('new Date().getDay()')) + 2) % 7;
  const row = (dow) => (dow + 6) % 7; // Week tab rows run Monday first
  const other = (bio + 1) % 7;
  const othersText = [1, 2, 3, 4, 5, 6, 0].filter((d) => d !== bio).map((d) => SHORT[d]).join(', ');

  // ---- 1. setup
  await until(`/\\d/.test(document.getElementById('nowTime').textContent) && document.querySelectorAll('#dial .tick').length === 60`, 10000, 'the Today tab');
  ok('starts on Today', await js(visible('tab-today')));
  check('the clock face: a 60-tick minute track, 10 hour markers (a double one at 12)', [await js(`document.querySelectorAll('#dial .tick').length`), await js(`document.querySelectorAll('#dial .index').length`)], [60, 11]);
  check('the digital time under it is the time now', await text('nowTime'), await js(`new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }).replace(/\\s*[AP]M$/i, '')`));
  const handNow = await js(`(() => { const d = new Date(); return ((d.getHours() % 12) * 30 + d.getMinutes() / 2) % 360; })()`);
  const handDrawn = await js(`Number(/rotate\\(([\\d.]+)/.exec(document.querySelector('#dial .hourHand').getAttribute('transform'))[1])`);
  ok('the hour hand points at the time', Math.abs(handDrawn - handNow) < 1 || Math.abs(handDrawn - handNow) > 359, `${handDrawn} vs ${handNow}`);
  const s1 = await js(`document.querySelector('#dial .secondHand').getAttribute('transform')`);
  await sleep(300);
  ok('the seconds hand sweeps', s1 !== await js(`document.querySelector('#dial .secondHand').getAttribute('transform')`));
  check('nothing set yet: says so', [await text('nextTime'), await text('nextInfo')], ['No alarm', 'Set one below, or add your classes.']);
  ok('no alarm hand without an alarm', await js(`getComputedStyle(document.querySelector('#dial .alarmHand')).display === 'none'`));
  ok('weather starts off, as an offer', await js(`document.getElementById('wxCard').classList.contains('empty')`) && (await text('wxText')) === 'Add your local weather');
  check('nothing goes to Open-Meteo until you pick a place', asked.length, 0);
  ok('no Preview tag on its own site', !(await js(`document.body.classList.contains('preview')`)));
  check('lock-screen status starts at 0 of 4', await text('lockChipText'), 'Lock-screen alarm: set up (0 of 4)');
  const sheetOpen = (id) => js(`document.getElementById('${id}').classList.contains('open')`);

  // ---- weather: search a town, pick it, the forecast comes in
  await click('#wxCard');
  ok('the weather sheet opens', await sheetOpen('wxSheet'));
  await js(`(() => { document.getElementById('wxQuery').value = 'Nowhereville'; document.getElementById('wxForm').requestSubmit(); })()`);
  await until(`document.getElementById('wxNote').textContent.startsWith('No town')`, 5000, 'no towns found');
  ok('no such town: says so', true);
  await js(`(() => { document.getElementById('wxQuery').value = 'Springfield'; document.getElementById('wxForm').requestSubmit(); })()`);
  await until(`document.querySelectorAll('#wxResults button').length === 2`, 5000, 'the town list');
  check('towns are listed with their state and country', await js(`document.querySelector('#wxResults button').textContent`), 'Springfield, Illinois, United States');
  ok('the search went to Open-Meteo\'s town search', asked.some((u) => u.startsWith('https://geocoding-api.open-meteo.com/v1/search?name=Springfield')));
  await click('#wxResults button');
  ok('picking a town closes the sheet', !(await sheetOpen('wxSheet')));
  await until(`document.getElementById('wxTemp').textContent === '48°'`, 5000, 'the forecast');
  check('Today shows the weather', [await text('wxLabel'), await text('wxText'), await text('wxHiLo')], ['Weather · Springfield', 'Partly cloudy', 'H 55°  L 39°  ·  10% rain']);
  check('and so does the clock face, in the small dial', await js(`document.querySelector('#dial .subText').textContent`), '48°');
  let fUrl = asked.find((u) => u.startsWith('https://api.open-meteo.com/v1/forecast?'));
  ok('only a rough place goes out (0.1°, about 10 km)', /^https:\/\/api\.open-meteo\.com\/v1\/forecast\?latitude=39\.8&longitude=-89\.6&/.test(fUrl), fUrl);
  ok('in °F here (US English)', fUrl.includes('temperature_unit=fahrenheit'));
  check('the forecast is kept on the phone', await js(`JSON.parse(localStorage.getItem('alarmme.wx')).fc.now.temp`), 48.2);
  await click('#wxCard');
  await click('#wxUnit [data-v="C"]');
  await until(`document.querySelector('#wxUnit .on').dataset.v === 'C'`, 3000, 'the °C button');
  ok('°C asks for Celsius', await (async () => { for (let i = 0; i < 30 && !asked.some((u) => u.includes('celsius')); i++) await sleep(100); return asked.some((u) => u.includes('celsius')); })());
  await click('#wxUnit [data-v="F"]');
  await click('#wxHere');
  await until(`document.getElementById('wxLabel').textContent === 'Weather · My location' && document.getElementById('wxTemp').textContent === '48°'`, 8000, 'the forecast for my location');
  fUrl = asked.filter((u) => u.startsWith('https://api.open-meteo.com/v1/forecast?')).pop();
  ok('my location, rounded to 0.1° before it goes out', fUrl.includes('latitude=39.8&longitude=-89.7&'), fUrl);
  ok('in °F again', fUrl.includes('temperature_unit=fahrenheit'));

  // ---- the morning reading
  const rq = (sel) => js(`document.querySelector('${sel}').textContent`);
  ok('Today has a morning reading', (await rq('#readCard .readQuote')).length > 20, await rq('#readCard .readQuote'));
  ok('saying who and where it is from', /^(Marcus Aurelius|Seneca|Epictetus|David Goggins)[^·]* · \S/.test(await rq('#readCard .readWho')), await rq('#readCard .readWho'));
  ok('the story starts closed', !(await js(`document.querySelector('#readCard .readMore').open`)));
  await click('#readCard .readMore summary');
  ok('a tap opens the story behind it', (await js(`document.querySelector('#readCard .readMore').open`)) && (await rq('#readCard .readStory')).length >= 150);
  ok('Stoic readings link the full public-domain text', await js(`(() => { const c = document.getElementById('readCard'), a = c.querySelector('.readLink');
    return /^David Goggins/.test(c.querySelector('.readWho').textContent) ? a.classList.contains('hidden')
      : (a.href.startsWith('http://classics.mit.edu/') || a.href.startsWith('https://en.wikisource.org/')) && a.target === '_blank'; })()`));
  const firstRead = await rq('#readCard .readQuote');
  await click('#readCard .readNext');
  ok('"Another one" gives a different reading', (await rq('#readCard .readQuote')) !== firstRead);

  await tabTo('classes');
  ok('tab indicator slid to Classes', (await js(`document.getElementById('tabInk').style.transform`)) === 'translateX(200%)');
  await type('semStart', await key(-7));
  await type('semEnd', await key(100));
  await click('#addClass');
  ok('add-class sheet opens', await sheetOpen('classSheet'));
  await type('className', 'Calc II');
  for (const d of ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su']) await pickDay(d);
  await type('classTime', '09:00');
  await type('classPlace', 'Math 204');
  await click('#classSave');
  ok('sheet closes after saving', !(await sheetOpen('classSheet')));
  await click('#addClass');
  await type('className', 'Biology');
  await pickDay(SHORT[bio].slice(0, 2));
  await type('classTime', '07:30');
  await click('#classSave');
  check('two classes listed', await js(`document.querySelectorAll('#classRows .classRow').length`), 2);
  await click('#addClass');
  await type('className', 'No days');
  await click('#classSave');
  check('a class needs a day', await text('classNote'), 'Pick at least one day.');
  await click('#classSheet .sheetClose');
  ok('Cancel closes the sheet', !(await sheetOpen('classSheet')));
  check('Cancel added nothing', await js(`document.querySelectorAll('#classRows .classRow').length`), 2);
  // 1.21: import classes from a calendar file (.ics). Calc II is already here, so only Art History is new.
  const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'BEGIN:VEVENT', 'SUMMARY:Calc II', 'DTSTART:20270111T090000', 'RRULE:FREQ=WEEKLY;BYDAY=MO,WE', 'END:VEVENT',
    'BEGIN:VEVENT', 'SUMMARY:Art History', 'LOCATION:Hall 3', 'DTSTART:20270112T130000', 'RRULE:FREQ=WEEKLY;BYDAY=TU,TH', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
  await js(`(() => { const dt = new DataTransfer(); dt.items.add(new File([${JSON.stringify(ics)}], 'classes.ics', { type: 'text/calendar' }));
    const inp = document.getElementById('icsFile'); inp.files = dt.files; inp.dispatchEvent(new Event('change', { bubbles: true })); })()`);
  await until(visible('icsPreview'), 3000, 'the calendar import preview');
  ok('the calendar file is read on the phone: 1 new class, the duplicate skipped', (await text('icsNote')).startsWith('Found 1 class (1 already here, skipped)'), await text('icsNote'));
  check('the preview shows it with its days, time and room', await js(`document.querySelector('#icsRows .daySub').textContent`), 'Tue, Thu · 1:00 PM · Hall 3');
  await click('#icsAdd');
  check('Add puts exactly one class in', await js(`document.querySelectorAll('#classRows .classRow').length`), 3);
  ok('the preview closes', !(await js(visible('icsPreview'))));
  await js(`[...document.querySelectorAll('#classRows .classRow')].find((b) => b.textContent.startsWith('Art History')).click()`);
  await click('#classDelete');
  check('(the imported class is taken off again for the rest of the test)', await js(`document.querySelectorAll('#classRows .classRow').length`), 2);
  await click('#classRows .classRow');
  check('tapping a class opens it for editing', await text('classFormTitle'), 'Edit class');
  await click('#classSheet .sheetClose');

  await tabTo('week');
  check('7 days', await js(`document.querySelectorAll('#weekRows .dayRow').length`), 7);
  check('Calc II day: 90 min before 9:00', await weekInput(row(other)), '07:30');
  check('Biology day: 90 min before 7:30', await weekInput(row(bio)), '06:00');
  ok('worked out automatically', (await js(`document.querySelectorAll('#weekRows .daySub')[${row(other)}].textContent`)).includes('AUTO'));
  // Picking the first number of a time used to save and redraw at once, closing the field mid-edit.
  const [kept, notYet, savedOnLeave] = await js(`(() => {
    const inp = document.querySelectorAll('#weekRows input')[${row(other)}];
    inp.focus(); inp.value = '06:15';
    inp.dispatchEvent(new Event('input', { bubbles: true })); inp.dispatchEvent(new Event('change', { bubbles: true }));
    const kept = document.querySelectorAll('#weekRows input')[${row(other)}] === inp && document.activeElement === inp;
    const notYet = document.querySelectorAll('#weekRows .daySub')[${row(other)}].textContent.includes('AUTO');
    inp.blur();
    return [kept, notYet, document.querySelectorAll('#weekRows .daySub')[${row(other)}].textContent.includes('BY HAND')];
  })()`);
  ok('setting a time keeps the field open until you leave it', kept && notYet);
  ok('the time saves when you leave the field', savedOnLeave);
  check('saved time', await weekInput(row(other)), '06:15');
  await click('#resetWeek');
  check('back to class times', await weekInput(row(other)), '07:30');
  await js(`(() => { const s = document.getElementById('ready'); s.value = '60'; s.dispatchEvent(new Event('change', { bubbles: true })); })()`);
  check('1 hour before: 8:00', await weekInput(row(other)), '08:00');
  check('7 alarms a week', await text('weekSummary'), '7 alarms a week');

  await tabTo('settings');
  await type('name', 'Alex');
  check('five reading themes, Hope included', await js(`[...document.querySelectorAll('#readThemes button')].map((b) => b.textContent).join(',')`), 'Gratitude,Hunger,Angst,Sin,Hope');
  check('from: Stoics, Goggins, Modern, Anime, all on', await js(`[...document.querySelectorAll('#readGroups button.on')].map((b) => b.textContent).join(',')`), 'Stoics,Goggins,Modern,Anime');
  await js(`[...document.querySelectorAll('#readThemes button')].filter((b) => b.dataset.v !== 'sin').forEach((b) => b.click())`);
  const themesOn = () => js(`[...document.querySelectorAll('#readThemes button.on')].map((b) => b.dataset.v)`);
  check('reading themes: just Sin', await themesOn(), ['sin']);
  await click('#readThemes [data-v="sin"]');
  check('the last theme stays on', await themesOn(), ['sin']);
  await js(`[...document.querySelectorAll('#readGroups button')].filter((b) => b.dataset.v !== 'anime').forEach((b) => b.click())`);
  check('readings from anime only', await js(`[...document.querySelectorAll('#readGroups button.on')].map((b) => b.dataset.v)`), ['anime']);
  check('status after adding classes', await text('lockStatusText'), 'Lock-screen alarm: set up (1 of 4)');
  await click('#openLock');
  ok('lock-screen setup opens', await sheetOpen('lockSheet'));
  const clock = await js(`[...document.querySelectorAll('#clockList li')].map((l) => l.textContent)`);
  check('two Clock alarms to make', clock.length, 2);
  ok('Clock list: 6:30 on the Biology day', /^6:30 AM/.test(clock[0]) && clock[0].includes(`AM${SHORT[bio]}Backups`), clock[0]);
  ok('Clock list: 8:00 on the other days, with backups', /^8:00 AM/.test(clock[1]) && clock[1].includes(`${othersText}Backups 8:05 AM and 8:10 AM`), clock[1]);
  const scenes = await js(`[...document.querySelectorAll('#sceneList li')].map((l) => l.textContent)`);
  ok('optional sunrise scene: 15 min before each Clock alarm', scenes.length === 2 && scenes[0].startsWith('6:15 AM') && scenes[0].endsWith('For the 6:30 AM alarm') && scenes[1].startsWith('7:45 AM'), scenes.join(' | '));
  const link = await js(`document.getElementById('wakeLink').value`);
  await click('#clockDone');
  await click('#copyLink');
  await click('#shortcutDone');
  ok('three steps ticked', await js(`['stepClasses','stepClock','stepShortcut'].every((id) => document.getElementById(id).classList.contains('done')) && !document.getElementById('stepTest').classList.contains('done')`));
  check('progress bar at 3 of 4', await js(`document.getElementById('lockBar').style.width`), '75%');
  check('the scene times are not a setup step', await js(`document.querySelectorAll('#lockSheet .lockStep').length`), 4);
  await click('#lockSheet .sheetClose');
  check('status: 3 of 4', await text('lockStatusText'), 'Lock-screen alarm: set up (3 of 4)');
  ok('wake link points at this copy', link.startsWith(`${BASE}?wake=1&d=`) || link.startsWith(`${BASE}index.html?wake=1&d=`), link.slice(0, 80));

  await tabTo('today');
  ok('Today shows the next alarm', /\d/.test(await text('nextTime')) && /^in /.test(await text('nextIn')), `${await text('nextTime')} ${await text('nextIn')}`);
  ok('the alarm hand is out', await js(`getComputedStyle(document.querySelector('#dial .alarmHand')).display !== 'none'`));
  ok('the sleep arc shows only when the alarm is under 12 hours away', await js(`(() => {
    const d = document.querySelector('#dial .sleepArc').getAttribute('d'), m = /in (\\d+) h/.exec(document.getElementById('nextIn').textContent);
    return m && Number(m[1]) >= 12 ? d === '' : d.startsWith('M');
  })()`));
  check('the reading follows the themes you picked', await js(`document.querySelector('#readCard .readTheme').textContent`), 'Sin');
  ok('and comes from anime (Vinland Saga or Fullmetal Alchemist on Sin)', /^(Thors|Edward Elric) · /.test(await js(`document.querySelector('#readCard .readWho').textContent`)), await js(`document.querySelector('#readCard .readWho').textContent`));
  ok('the weather card gives the forecast at the alarm', /^At your .+ alarm\d+°/.test(await text('wxWake')), await text('wxWake'));
  ok('no Lock in button on Today', !(await js(`!!document.querySelector('#tab-today #arm, #tab-today .lockIn')`)));
  ok('Lock in for tonight is in Settings', await js(`!!document.querySelector('#tab-settings #arm')`));
  check('small schedule: the next 7 days', await js(`document.querySelectorAll('#weekStrip .stripDay').length`), 7);
  check('the next alarm is lit in it', await js(`document.querySelectorAll('#weekStrip .stripDay.next').length`), 1);
  ok('it shows the semester week', /^Week \d+ of 16$/.test(await text('weekCardNote')), await text('weekCardNote'));
  ok('no recent alarms yet', (await text('recentList')).startsWith('Nothing yet'));
  await click('#weekCard');
  ok('tapping the schedule opens Week', await js(visible('tab-week')));
  await tabTo('today');
  await click('#openSet');
  ok('Set an alarm opens the new-alarm sheet', await sheetOpen('setSheet'));
  check('it starts on today', await js(`document.querySelector('#newDays button.on').textContent`), 'Today');
  check('and as a one-time alarm, not weekly', await js(`document.getElementById('addWeek').getAttribute('aria-pressed')`), 'false');
  // Set new alarm: 30 minutes from now, on "Today" (if that's after midnight, it rolls to tomorrow by itself)
  const soon = await js(`(() => { const d = new Date(Date.now() + 30 * 60e3); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); })()`);
  const soonText = await js(`new Date(2000, 0, 1, ${Number(soon.slice(0, 2))}, ${Number(soon.slice(3))}).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })`);
  const [fieldKept, shownLive] = await js(`(() => {
    const inp = document.getElementById('newTime');
    inp.focus(); inp.value = '${soon}';
    inp.dispatchEvent(new Event('input', { bubbles: true })); inp.dispatchEvent(new Event('change', { bubbles: true }));
    const kept = document.activeElement === inp && inp.value === '${soon}';
    inp.blur();
    return [kept, document.getElementById('newTimeText').textContent];
  })()`);
  ok('picking a time keeps the time field open', fieldKept);
  check('the big time follows the wheel', shownLive, soonText);
  ok('it says when it will ring', /^Rings (today|tomorrow) at |has passed today/.test(await text('setNote')), await text('setNote'));
  ok('a 30-minute nap gets no sleep-cycle note', !(await js(visible('setSleep'))), await text('setSleep'));
  await click('#setAlarm');
  ok('the sheet closes when it\'s set', !(await sheetOpen('setSheet')));
  ok('Set: confirmed on Today', (await text('setDone')).startsWith('✓ Set:'), await text('setDone'));
  ok('the next alarm is the new one-time alarm', (await text('nextTime')) === soonText && (await text('nextInfo')) === 'One-time alarm', `${await text('nextTime')} ${await text('nextInfo')}`);
  check('the alarm hand points at it', await js(`Number(/rotate\\(([\\d.]+)/.exec(document.querySelector('#dial .alarmHand').getAttribute('transform'))[1])`),
    ((Number(soon.slice(0, 2)) % 12) * 30 + Number(soon.slice(3)) / 2));
  ok('and the sleep arc runs to it', (await js(`document.querySelector('#dial .sleepArc').getAttribute('d')`)).startsWith('M'));
  check('the 7-day strip marks it', await js(`document.querySelectorAll('#weekStrip .stripDay.once').length`), 1);
  check('a one-time alarm leaves the week alone', await weekInput(row(other)), '08:00');
  await click('#nextRemove');
  ok('Remove takes it off again', (await text('nextInfo')) !== 'One-time alarm' && (await js(visible('setDone'))) === false, await text('nextInfo'));
  // Add to my week: a weekday chip, the toggle, Set -> that weekday's usual alarm, by hand
  await click('#openSet');
  const chip = 3, chipDow = await js(`(new Date().getDay() + 3) % 7`);
  await click(`#newDays button:nth-child(${chip + 1})`);
  await click('#addWeek');
  ok('the toggle names the day', (await text('addWeekText')).includes(['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][chipDow]), await text('addWeekText'));
  await js(`(() => { const e = document.getElementById('newTime'); e.value = '06:45'; e.dispatchEvent(new Event('change', { bubbles: true })); })()`);
  await click('#setAlarm');
  await tabTo('week');
  check('added to the week: that day is 6:45 by hand', [await weekInput(row(chipDow)), (await js(`document.querySelectorAll('#weekRows .daySub')[${row(chipDow)}].textContent`)).includes('BY HAND')], ['06:45', true]);
  await click('#resetWeek');
  await tabTo('today');

  // 1.21: typed alarms in the same sheet
  await click('#openSet');
  await type('typedAlarm', 'in 6 hours');
  ok('6 hours out: where it falls in your sleep cycles (an estimate)', (await js(visible('setSleep'))) && /sleep cycles|Lighter sleep around/.test(await text('setSleep')), await text('setSleep'));
  ok('the wheel\'s day and note step aside for what was typed', !(await js(`document.getElementById('setNote').offsetParent`)) && !(await js(`document.getElementById('newDays').offsetParent`)));
  await type('typedAlarm', 'fri 7am');
  ok('typing "fri 7am" is understood', (await text('typedNote')).startsWith('✓ Friday') && (await text('typedNote')).includes('7:00 AM'), await text('typedNote'));
  check('the button says what it will do', await text('setAlarm'), 'Set this alarm');
  await click('#setAlarm');
  ok('it becomes a one-time Friday 7:00 alarm', !(await sheetOpen('setSheet')) && (await js(`JSON.parse(localStorage.getItem('alarmme.v1')).once.some((o) => new Date(o.day + 'T12:00').getDay() === 5 && o.time === '07:00')`)), await text('setDone'));
  await tabTo('week');
  check('Week lists it', await js(`document.querySelectorAll('#oneOffRows .oneOffRow').length`), 1);
  await click('#oneOffRows .chipDel');
  await tabTo('today');
  await click('#openSet');
  await type('typedAlarm', 'nonsense');
  ok('nonsense: says what to fix', await js(`document.getElementById('typedNote').classList.contains('bad')`) && (await text('typedNote')).startsWith('Add a time'), await text('typedNote'));
  await click('#setAlarm');
  ok('and sets nothing', (await sheetOpen('setSheet')) && (await js(`JSON.parse(localStorage.getItem('alarmme.v1')).once.length`)) === 0);
  await type('typedAlarm', 'every saturday at 9');
  ok('"every saturday at 9" is a weekly alarm', (await text('typedNote')).startsWith('✓ Sat at 9:00 AM, every week'), await text('typedNote'));
  await click('#setAlarm');
  await tabTo('week');
  check('Saturday is 9:00 by hand', [await weekInput(row(6)), (await js(`document.querySelectorAll('#weekRows .daySub')[${row(6)}].textContent`)).includes('BY HAND')], ['09:00', true]);
  await click('#resetWeek');
  await tabTo('today');

  // ---- 2. Try it now
  await tabTo('settings');
  await click('#test');
  await until(visible('armed'), 3000, 'the night screen');
  await sleep(1500);
  ok('nothing plays on the media player while it waits (no lock-screen player)', await js(`document.getElementById('player').paused && !document.getElementById('player').getAttribute('src')`));
  await until(visible('ringing'), 15000, 'the alarm');
  ok('rings after about 10 s', true);
  ok('shows today\'s first class', (await text('ringClassText')).startsWith('Calc II'), await text('ringClassText'));
  check('the alarm is playing', await js(`!document.getElementById('player').paused`), true);
  ok('the song loops', await js(`document.getElementById('player').loop && document.getElementById('player').src.startsWith('blob:')`));
  await until(`document.getElementById('caption').textContent.length > 0`, 4000, 'the words on screen');
  ok('the song\'s words show on screen', /Rise and shine|Out of bed|No more sleep|Wake up, wake up|♪/.test(await text('caption')), await text('caption'));
  ok('the weather outside shows while it rings', (await js(visible('ringWx'))) && /^\d+° · /.test(await text('ringWxText')), await text('ringWxText'));
  ok('the phone\'s voice stays quiet while it rings', !(await js(`speechSynthesis.speaking || speechSynthesis.pending`)));
  await until(`document.body.dataset.level === '1'`, 25000, 'the alarm to get louder');
  const top = await js(`document.getElementById('player').currentTime`);
  ok('it gets louder at the end of a loop, starting the louder song from the top', top < 1.5, `at ${top.toFixed(2)} s`);
  ok('still quiet: the phone\'s voice never talks over the song', !(await js(`speechSynthesis.speaking || speechSynthesis.pending`)));
  ok('emergency stop on the ringing screen', await js(visible('sosRing')));
  await click('#imup');
  await until(visible('confirm'), 3000, 'the type check');
  check('type check line', (await text('typeTarget')).trim(), 'I am up for Calc II');
  await type('typeInput', 'i am up for calc');
  ok('half typed: still on the check', await js(visible('confirm')));
  // Write down what the phone's voice is asked to say (the words, in order).
  await js(`(() => { window.__said = []; const speak = speechSynthesis.speak.bind(speechSynthesis);
    speechSynthesis.speak = (u) => { window.__said.push(u.text); speak(u); }; })()`);
  await type('typeInput', 'i am up for calc ii');
  await until(visible('done'), 3000, 'the done screen');
  check('done title', await text('doneTitle'), "You're up, Alex.");
  check('practice badge', await text('badge'), 'Practice run');
  check('siren stopped', await js(`document.getElementById('player').paused`), true);
  ok('today\'s classes on the done screen', (await text('doneClasses')).includes('Calc II'));
  check('the same morning reading once you are up', await js(`document.querySelector('#doneRead .readQuote').textContent`), await js(`document.querySelector('#readCard .readQuote').textContent`));
  ok('and the weather for getting out the door', (await js(visible('doneWx'))) && /^\d+°$/.test(await text('doneWxTemp')), await text('doneWxTemp'));
  await until(`window.__said.length >= 2`, 20000, 'the voice after the alarm');
  const said = await js(`window.__said`);
  ok('once it turns off, the voice reads the quote first', said[0].startsWith(await js(`document.querySelector('#doneRead .readQuote').textContent.replace(/[…"]/g, '').trim().slice(0, 30)`)) && /(Thors|Edward Elric)\.$/.test(said[0]), said[0]);
  ok('then says good morning', said[1].startsWith('Good morning, Alex. It\'s ') && said.length === 2, said.slice(1).join(' | '));
  ok('a fuller briefing: the weather and every class today with its room', /\d+ degrees/.test(said[1]) && /One class today: Calc II at 9:00 AM in Math 204\./.test(said[1]), said[1]);
  await click('#back');
  check('the test shows in Recent alarms', await js(`document.querySelector('#recentList .recentRow .tag').textContent`), 'Test');
  await tabTo('settings');
  await click('#readVoice');
  await js(`window.__said = []`);
  await click('#voiceTest');
  await until(`window.__said.length >= 1`, 5000, 'Hear it');
  await sleep(1500);
  ok('reading aloud off: just good morning', await js(`window.__said.length === 1 && window.__said[0].startsWith('Good morning')`), await js(`window.__said.join(' | ')`));
  await click('#readVoice');
  await js(`speechSynthesis.cancel()`);
  await tabTo('today');

  // drag the rim of the clock: a draft alarm in 5-minute steps on the card below, kept only on Set
  await js(`(() => {
    const g = document.querySelector('#dial .grab'), r = document.getElementById('dial').getBoundingClientRect(), d = new Date();
    const deg = (((d.getHours() % 12) * 60 + d.getMinutes() + 20) / 720) * 360, rad = (a) => (a * Math.PI) / 180;
    const ev = (t, a) => g.dispatchEvent(new PointerEvent(t, { bubbles: true, cancelable: true, pointerId: 1, clientX: r.left + r.width / 2 + r.width * 0.38 * Math.sin(rad(a)), clientY: r.top + r.height / 2 - r.width * 0.38 * Math.cos(rad(a)) }));
    ev('pointerdown', deg + 20); ev('pointermove', deg + 8); ev('pointermove', deg); ev('pointerup', deg);
  })()`);
  ok('the clock face has its 12 numbers', (await js(`[...document.querySelectorAll('#dial .num')].map((n) => n.textContent).join(' ')`)) === '1 2 3 4 5 6 7 8 9 10 11 12');
  ok('dragging the rim drafts an alarm about 20 minutes out', (await text('nextLabel')) === 'New alarm' && /^in (1[5-9]|2[0-5]) min/.test(await text('nextIn')) && (await js(visible('dialSet'))) === true, `${await text('nextLabel')} ${await text('nextTime')} ${await text('nextIn')}`);
  ok('in 5-minute steps', /:\d[05]/.test(await text('nextTime')), await text('nextTime'));
  ok('a 20-minute draft gets no sleep-cycle note either', !(await js(visible('sleepHint'))), await text('sleepHint'));
  const draftTime = await text('nextTime');
  // the big hands glide to the alarm, the sky shows its sun or moon, and the small clock keeps the time now
  const hourAt = `Number(/rotate\\(([\\d.]+)/.exec(document.querySelector('#dial .hourHand').getAttribute('transform'))[1])`;
  const miniAt = `Number(/rotate\\(([\\d.]+)/.exec(document.querySelector('#mini .hourHand').getAttribute('transform'))[1])`;
  const dm = /(\d+):(\d+)/.exec(draftTime), draftAngle = ((Number(dm[1]) % 12) + Number(dm[2]) / 60) * 30;
  const nowAngle = () => { const d = new Date(); return ((d.getHours() % 12) + d.getMinutes() / 60) * 30; };
  const off = (a, b) => { const d = Math.abs(a - b) % 360; return Math.min(d, 360 - d); };
  await sleep(900);
  ok('the big hour hand glides to the alarm you are setting', off(await js(hourAt), draftAngle) < 0.6, `${await js(hourAt)} vs ${draftAngle}`);
  ok('the small clock keeps the time now', off(await js(miniAt), nowAngle()) < 0.6 && (await text('miniLabel')) === 'Now');
  const dh = (Number(dm[1]) % 12) + (/PM/.test(draftTime) ? 12 : 0), isDay = dh >= 6 && dh < 18;
  ok('the sky under the clock shows the sun by day and the moon by night, with the time until you are up', (await js(`document.getElementById('nightArc').dataset.body`)) === (isDay ? 'sun' : 'moon') && /min until you're up$/.test(await text('arcText')) && (await js(`getComputedStyle(document.getElementById(${JSON.stringify(isDay ? 'skySun' : 'skyMoon')})).opacity`)) === '1' && /translate\(/.test(await js(`document.getElementById(${JSON.stringify(isDay ? 'skySun' : 'skyMoon')}).style.transform`)), `${await js(`document.getElementById('nightArc').dataset.body`)} ${await text('arcText')}`);
  ok('AM and PM carry a sun and a moon', (await js(`document.querySelectorAll('#dialAp .apIcon').length`)) === 2);
  await click('#miniClock');
  await sleep(900);
  ok('tap the small clock to make it the main one: the big hands show now, the small one the alarm', off(await js(hourAt), nowAngle()) < 0.6 && off(await js(miniAt), draftAngle) < 0.6 && (await text('miniLabel')) === 'Alarm', `${await js(hourAt)} ${await js(miniAt)} ${await text('miniLabel')}`);
  await click('#miniClock');
  await click('#dialAp [data-v="' + (/AM/.test(draftTime) ? 'pm' : 'am') + '"]');
  ok('the AM/PM switch moves it 12 hours', /^in 1[12] h/.test(await text('nextIn')), await text('nextIn'));
  await click('#dialAp [data-v="' + (/AM/.test(draftTime) ? 'am' : 'pm') + '"]');
  await click('#dialOk');
  ok('Set keeps it as a one-time alarm', (await text('nextTime')) === draftTime && (await text('nextInfo')) === 'One-time alarm' && (await js(visible('dialSet'))) === false, `${await text('nextTime')} ${await text('nextInfo')}`);
  await sleep(1200);
  ok('after Set the hands are back on the time now', off(await js(hourAt), nowAngle()) < 0.6, String(await js(hourAt)));
  await click('#nextRemove');

  // ---- 3. offline
  await js(`navigator.serviceWorker.ready.then(() => true)`);
  await until(`caches.keys().then((k) => k.includes('${SHELL}'))`, 10000, 'the offline cache');
  await new Promise((r) => server.close(r));
  server.closeAllConnections?.();
  errors.length = 0;
  await page.send('Page.reload', { ignoreCache: false });
  await sleep(500);
  await until(`document.readyState === 'complete' && document.getElementById('nextInfo') && /\\d/.test(document.getElementById('nextInfo').textContent)`, 15000, 'the app offline');
  ok('starts with the server off', true);
  ok('schedule kept offline', /\d/.test(await text('weekStrip')) && (await text('nextInfo')).includes('Calc II'), await text('nextInfo'));
  check('the last forecast is kept offline', await text('wxTemp'), '48°');
  ok('no script errors offline', !errors.length, errors.join(' | '));

  // ---- 4. wake link, offline
  await tabTo('classes');
  await type('breakFrom', today); await type('breakTo', today);
  await click('#breakAdd');
  await page.send('Page.navigate', { url: link });
  await until(visible('done'), 10000, 'the break-day screen');
  check('break day stays quiet', await text('doneTitle'), 'Break day.');
  ok('quiet screen offers Ring anyway', await js(visible('ringAnyway')));
  await click('#back');
  await tabTo('classes');
  await click('#breakRows .chipDel');
  errors.length = 0;
  await page.send('Page.navigate', { url: link });
  await until(visible('ringing'), 10000, 'the wake link to ring');
  ok('wake link rings on a class day', true);
  await until(`document.getElementById('caption').textContent.length > 0`, 4000, 'the words after the wake link');
  await click('#imup');
  await until(visible('confirm'), 3000, 'the type check');
  await type('typeInput', 'I am up for Calc II');
  await until(visible('done'), 3000, 'the done screen');
  ok('a real morning is scored', /^Up/.test(await text('badge')), await text('badge'));
  await click('#back');
  ok('the morning shows in Recent alarms', ['First alarm ✓', 'Late'].includes(await js(`document.querySelector('#recentList .recentRow .tag').textContent`)));
  ok('no script errors on the wake link', !errors.length, errors.join(' | '));
  await page.send('Page.navigate', { url: link });
  await until(visible('done'), 10000, 'the already-up screen');
  check('a backup alarm right after stays quiet', await text('doneTitle'), "You're already up.");

  // ---- 5. the lock-screen status follows what really happened
  await click('#back');
  check('the break day changed the schedule after the link was copied', await text('lockChipText'), 'Schedule changed: copy your link again');
  await click('#lockChip');
  ok('the test step ticked itself when the Shortcut link opened', await js(`document.getElementById('stepTest').classList.contains('done')`));
  ok('the test step says it worked', (await text('stepTestText')).startsWith('Worked'), await text('stepTestText'));
  ok('the Shortcut step asks for the new link', await js(visible('linkStale')));
  await click('#copyLink');
  await click('#shortcutDone');
  await click('#lockSheet .sheetClose');
  check('all four steps: ready', await text('lockChipText'), 'Lock-screen alarm ready');
  check('ready chip turns lime', await js(`document.getElementById('lockChip').dataset.state`), 'ready');
  ok('a one-time alarm does not make the link out of date', await js(`(() => {
    document.getElementById('openSet').click();
    document.querySelectorAll('#newDays button')[4].click();
    const e = document.getElementById('newTime'); e.value = '05:45'; e.dispatchEvent(new Event('change', { bubbles: true }));
    document.getElementById('setAlarm').click();
    return document.getElementById('lockChipText').textContent === 'Lock-screen alarm ready';
  })()`));
  await tabTo('week');
  check('Week lists the one-time alarm', await js(`document.querySelectorAll('#oneOffRows .oneOffRow').length`), 1);
  await click('#oneOffRows .chipDel');
  ok('and removes it there', await js(`document.getElementById('oneOffCard').classList.contains('hidden')`));
  await js(`document.querySelectorAll('#weekRows .toggle')[${row(other)}].click()`);
  await sleep(400);
  check('switching a day off changes the Clock alarms', await text('lockChipText'), 'Alarm times changed: update Clock');

  // ---- weather off, and what went out
  await tabTo('settings');
  check('Settings shows the weather place', await text('wxStatusText'), 'My location · °F');
  await click('#wxSettings');
  await click('#wxOff');
  ok('weather off: forecast deleted from the phone', !(await js(`localStorage.getItem('alarmme.wx')`)) && (await text('wxStatusText')) === 'Off');
  await tabTo('today');
  ok('Today offers it again', await js(`document.getElementById('wxCard').classList.contains('empty')`));
  ok('Open-Meteo only ever got a rough place, never a name, class or alarm', asked.length > 0 && asked.every((u) => u.startsWith('https://api.open-meteo.com/v1/forecast?latitude=') || u.startsWith('https://geocoding-api.open-meteo.com/v1/search?name='))
    && asked.every((u) => !/Alex|Calc|Biology|Math|wake|07:|08:/i.test(u.replace(/name=(Springfield|Nowhereville)/, ''))), asked.join(' '));

  // ---- 1.21: gentle wake-up, the amber night screen, and walking it off
  await tabTo('settings');
  check('gentle wake-up: Off, 3, 5 or 10 min, 5 by default', [await js(`[...document.querySelectorAll('#dawnPick button')].map((b) => b.textContent).join(',')`), await js(`document.querySelector('#dawnPick .on').textContent`)], ['Off,3 min,5 min,10 min', '5 min']);
  check('amber night screen: on by default', await js(`document.getElementById('amberNight').getAttribute('aria-pressed')`), 'true');
  await click('#dawnPick [data-v="3"]');
  await click('#stopWith [data-v="walk"]');
  ok('Walk 30 steps is a way to turn it off', (await text('stopNote')).startsWith('Walk 30 steps'), await text('stopNote'));
  await tabTo('today');
  await click('#openSet');
  await type('typedAlarm', 'in 2 min');
  await click('#setAlarm');
  await tabTo('settings');
  await click('#arm');
  await until(visible('armed'), 3000, 'the night screen');
  ok('the night screen is amber', await js(`document.getElementById('armed').classList.contains('amber')`));
  await until(`!!document.body.dataset.dawn`, 5000, 'the gentle wake-up');
  const red = (c) => parseInt(c.slice(1, 3), 16), c1 = await js(`document.body.dataset.dawn`);
  ok('inside the last 3 minutes the sunrise starts', /^#[0-9a-f]{6}$/.test(c1) && c1 !== '#000000', c1);
  await sleep(4000);
  const c2 = await js(`document.body.dataset.dawn`);
  ok('and warms as the alarm gets closer', red(c2) >= red(c1) && c2 !== c1, `${c1} -> ${c2}`);
  ok('the night screen shows it', (await js(`getComputedStyle(document.getElementById('armed')).backgroundColor`)) !== 'rgb(0, 0, 0)');
  await until(visible('ringing'), 130000, 'the alarm after the gentle wake-up');
  ok('the alarm still rings after it', !(await js(`!!document.body.dataset.dawn`)) && (await js(`document.getElementById('armed').style.background`)) === '');
  check('I\'m up says what comes next', await text('imup'), 'I\'m up. Start walking');
  await click('#imup');
  await until(visible('walk'), 3000, 'the walk check');
  check('it counts to 30', await text('stepCount'), '0/30');
  ok('typing instead is offered', await js(visible('walkType')));
  await js(`(async () => { // 30 steps, a bump and a dip about 0.4 s apart, like a walk
    const send = (m) => window.dispatchEvent(new DeviceMotionEvent('devicemotion', { accelerationIncludingGravity: { x: 0, y: m, z: 0 } }));
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    for (let i = 0; i < 5; i++) { send(9.81); await wait(40); }
    for (let i = 0; i < 32 && document.getElementById('walk').classList.contains('hidden') === false; i++) { send(13.5); await wait(120); send(9.6); await wait(300); }
  })()`);
  await until(visible('done'), 5000, 'the done screen after walking');
  ok('30 steps turn it off', /^Up/.test(await text('badge')), await text('badge'));
  await click('#back');
  // no motion sensor: it says so, and the type check is a tap away
  await tabTo('settings');
  await click('#test');
  await until(visible('ringing'), 15000, 'the practice alarm');
  await click('#imup');
  await until(visible('walk'), 3000, 'the walk check');
  await until(visible('walkNoSensor'), 5000, 'the no-sensor note');
  ok('no motion: it says so', (await text('walkNoSensor')).startsWith('No motion sensor here.'), await text('walkNoSensor'));
  await click('#walkType');
  await until(visible('confirm'), 3000, 'the type check');
  await type('typeInput', 'I am up for Calc II');
  await until(visible('done'), 3000, 'the done screen');
  ok('typing turns it off instead', true);
  ok('no script errors in the 1.21 features', !errors.length, errors.join(' | '));
} catch (e) {
  ok('browser test ran to the end', false, e.message);
} finally {
  await cleanup();
  page?.close();
  server.close();
  await sleep(500);
  try { edge.kill(); } catch {}
  await sleep(300);
  try { rmSync(PROFILE, { recursive: true, force: true }); } catch {}
  done();
}
