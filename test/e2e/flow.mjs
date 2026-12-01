// Run: node test/e2e/flow.mjs
// Drives the real alarmMe in headless Microsoft Edge (Chrome DevTools Protocol, no extra packages):
//   1. set up a semester and two classes; Week, Clock setup and Today follow from them
//   2. Try it now -> rings -> "I'm up" -> type check -> done (practice run)
//   3. the local server is switched off, the page reloads: the offline cache must start the app
//   4. wake link (what the Shortcut opens), still offline: a break day stays quiet; a normal day rings
//      until the type check passes; a backup alarm right after says "already up"
// Edge's profile lives in test/e2e/.edge-profile (git-ignored) and is deleted after each run.
import { spawn } from 'node:child_process';
import { existsSync, readFileSync, rmSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve } from './serve.mjs';
import { suite } from '../lib/t.mjs';

const { check, ok, done } = suite('flow');
const HERE = dirname(fileURLToPath(import.meta.url));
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
  '--autoplay-policy=no-user-gesture-required', '--mute-audio', '--disable-extensions', '--window-size=390,844', BASE], { stdio: 'ignore' });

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
  await until(`document.getElementById('nextTime').textContent !== '--:--'`, 10000, 'the Today tab');
  ok('starts on Today', await js(visible('tab-today')));
  check('no classes: next alarm is off', await text('nextTime'), 'Off');
  check('asks for classes', await text('nextInfo'), 'Add your classes to get alarms.');
  ok('no Preview tag on its own site', !(await js(`document.body.classList.contains('preview')`)));
  check('lock-screen status starts at 0 of 4', await text('lockChipText'), 'Lock-screen alarm: set up (0 of 4)');
  const sheetOpen = (id) => js(`document.getElementById('${id}').classList.contains('open')`);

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
  check('status after adding classes', await text('lockStatusText'), 'Lock-screen alarm: set up (1 of 4)');
  await click('#openLock');
  ok('lock-screen setup opens', await sheetOpen('lockSheet'));
  const clock = await js(`[...document.querySelectorAll('#clockList li')].map((l) => l.textContent)`);
  check('two Clock alarms to make', clock.length, 2);
  ok('Clock list: 6:30 on the Biology day', /^6:30 AM/.test(clock[0]) && clock[0].includes(`AM${SHORT[bio]}Backups`), clock[0]);
  ok('Clock list: 8:00 on the other days, with backups', /^8:00 AM/.test(clock[1]) && clock[1].includes(`${othersText}Backups 8:05 AM and 8:10 AM`), clock[1]);
  const link = await js(`document.getElementById('wakeLink').value`);
  await click('#clockDone');
  await click('#copyLink');
  await click('#shortcutDone');
  ok('three steps ticked', await js(`['stepClasses','stepClock','stepShortcut'].every((id) => document.getElementById(id).classList.contains('done')) && !document.getElementById('stepTest').classList.contains('done')`));
  check('progress bar at 3 of 4', await js(`document.getElementById('lockBar').style.width`), '75%');
  await click('#lockSheet .sheetClose');
  check('status: 3 of 4', await text('lockStatusText'), 'Lock-screen alarm: set up (3 of 4)');
  ok('wake link points at this copy', link.startsWith(`${BASE}?wake=1&d=`) || link.startsWith(`${BASE}index.html?wake=1&d=`), link.slice(0, 80));

  await tabTo('today');
  ok('Today shows the next alarm', /\d/.test(await text('nextTime')));
  ok('no Lock in button on Today', !(await js(`!!document.querySelector('#tab-today #arm, #tab-today .lockIn')`)));
  ok('Lock in for tonight is in Settings', await js(`!!document.querySelector('#tab-settings #arm')`));
  check('small schedule: the next 7 days', await js(`document.querySelectorAll('#weekStrip .stripDay').length`), 7);
  check('the next alarm is lit in it', await js(`document.querySelectorAll('#weekStrip .stripDay.next').length`), 1);
  ok('it shows the semester week', /^Week \d+ of 16$/.test(await text('weekCardNote')), await text('weekCardNote'));
  ok('no recent alarms yet', (await text('recentList')).startsWith('Nothing yet'));
  await click('#weekCard');
  ok('tapping the schedule opens Week', await js(visible('tab-week')));
  await tabTo('today');
  const onceKept = await js(`(() => {
    const inp = document.getElementById('onceTime'), before = document.getElementById('nextTime').textContent;
    inp.focus(); inp.value = '05:40'; inp.dispatchEvent(new Event('change', { bubbles: true }));
    const same = document.getElementById('nextTime').textContent === before;
    inp.blur();
    return same && /5:40/.test(document.getElementById('nextTime').textContent);
  })()`);
  ok('next alarm: saves when the time wheel closes, not on the first number', onceKept);
  await click('#onceUndo');

  // ---- 2. Try it now
  await tabTo('settings');
  await click('#test');
  await until(visible('armed'), 3000, 'the night screen');
  await until(visible('ringing'), 15000, 'the alarm');
  ok('rings after about 10 s', true);
  ok('shows today\'s first class', (await text('ringClassText')).startsWith('Calc II'), await text('ringClassText'));
  check('the alarm is playing', await js(`!document.getElementById('player').paused`), true);
  ok('the tune loops', await js(`document.getElementById('player').loop && document.getElementById('player').src.startsWith('blob:')`));
  await until(`document.getElementById('caption').textContent.length > 0`, 16000, 'a spoken line');
  const at = await js(`document.getElementById('player').currentTime`);
  ok('says something plain', /Good morning, Alex|time to get up|first class/i.test(await text('caption')), await text('caption'));
  ok('the voice talks in the gap after the tune, not over it', at > 8.4 && at < 13.1, `at ${at.toFixed(2)} s`);
  await until(`document.body.dataset.level === '1'`, 9000, 'the alarm to get louder');
  const top = await js(`document.getElementById('player').currentTime`);
  ok('it gets louder at the end of a loop, starting the louder tune from the top', top < 1.5, `at ${top.toFixed(2)} s`);
  ok('emergency stop on the ringing screen', await js(visible('sosRing')));
  await click('#imup');
  await until(visible('confirm'), 3000, 'the type check');
  check('type check line', (await text('typeTarget')).trim(), 'I am up for Calc II');
  await type('typeInput', 'i am up for calc');
  ok('half typed: still on the check', await js(visible('confirm')));
  await type('typeInput', 'i am up for calc ii');
  await until(visible('done'), 3000, 'the done screen');
  check('done title', await text('doneTitle'), "You're up, Alex.");
  check('practice badge', await text('badge'), 'Practice run');
  check('siren stopped', await js(`document.getElementById('player').paused`), true);
  ok('today\'s classes on the done screen', (await text('doneClasses')).includes('Calc II'));
  await click('#back');
  check('the test shows in Recent alarms', await js(`document.querySelector('#recentList .recentRow .tag').textContent`), 'Test');

  // ---- 3. offline
  await js(`navigator.serviceWorker.ready.then(() => true)`);
  await until(`caches.keys().then((k) => k.includes('alarmme-shell-v3'))`, 10000, 'the offline cache');
  await new Promise((r) => server.close(r));
  server.closeAllConnections?.();
  errors.length = 0;
  await page.send('Page.reload', { ignoreCache: false });
  await sleep(500);
  await until(`document.readyState === 'complete' && document.getElementById('nextTime') && /\\d/.test(document.getElementById('nextTime').textContent)`, 15000, 'the app offline');
  ok('starts with the server off', true);
  ok('schedule kept offline', /\d/.test(await text('weekStrip')) && (await text('nextInfo')).includes('Calc II'), await text('nextInfo'));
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
  await until(`document.getElementById('caption').textContent.length > 0`, 16000, 'a spoken line after the wake link');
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
  ok('a one-day change does not make the link out of date', await js(`(() => { const e = document.getElementById('onceTime'); e.value = '05:45'; e.dispatchEvent(new Event('change', { bubbles: true })); return document.getElementById('lockChipText').textContent === 'Lock-screen alarm ready'; })()`));
  await tabTo('week');
  await js(`document.querySelectorAll('#weekRows .toggle')[${row(other)}].click()`);
  await sleep(400);
  check('switching a day off changes the Clock alarms', await text('lockChipText'), 'Alarm times changed: update Clock');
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
