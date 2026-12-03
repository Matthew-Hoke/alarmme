// Run: node test/e2e/shots.mjs
// Screenshots of every alarmMe screen at iPhone size (390 x 844), with a sample semester, saved to
// test/e2e/.shots/ (git-ignored). For looking at the design, not a pass/fail test.
import { spawn } from 'node:child_process';
import { existsSync, readFileSync, rmSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve } from './serve.mjs';
import { fakeWeather, NO_WEATHER_NET } from './fakewx.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const PROFILE = join(HERE, '.edge-profile'), OUT = join(HERE, '.shots');
const EDGE = ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe'].find((p) => existsSync(p));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const server = await serve(0);
const BASE = `http://127.0.0.1:${server.address().port}/`;
rmSync(PROFILE, { recursive: true, force: true }); mkdirSync(PROFILE, { recursive: true }); mkdirSync(OUT, { recursive: true });
const edge = spawn(EDGE, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${PROFILE}`, '--no-first-run', '--mute-audio',
  '--autoplay-policy=no-user-gesture-required', '--hide-scrollbars', NO_WEATHER_NET, BASE], { stdio: 'ignore' });
let port = 0;
for (let i = 0; i < 100 && !port; i++) { await sleep(100); try { port = Number(readFileSync(join(PROFILE, 'DevToolsActivePort'), 'utf8').split('\n')[0]); } catch {} }
let target;
for (let i = 0; i < 50 && !target; i++) { await sleep(100); try { target = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((t) => t.type === 'page'); } catch {} }
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r) => { ws.onopen = r; });
let id = 0; const waiting = new Map(), listeners = [];
ws.onmessage = (m) => { const msg = JSON.parse(m.data); if (msg.id && waiting.has(msg.id)) { waiting.get(msg.id)(msg.result); waiting.delete(msg.id); } else for (const l of listeners) l(msg); };
const send = (method, params = {}) => new Promise((r) => { const i = ++id; waiting.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
await fakeWeather({ send, on: (fn) => listeners.push(fn) }); // Open-Meteo answered locally: nothing goes online
const js = async (expression) => (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result?.value;
const shot = async (name) => { await sleep(350); const r = await send('Page.captureScreenshot', { format: 'png' }); writeFileSync(join(OUT, `${name}.png`), Buffer.from(r.data, 'base64')); console.log(`saved ${name}.png`); };

await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
await sleep(800);
// A sample spring semester that's under way.
await js(`(() => {
  const k = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  localStorage.setItem('alarmme.v1', JSON.stringify({ name: 'Alex', editedAt: Date.now(), wx: { name: 'Springfield', lat: 39.8, lon: -89.6 }, wxUnit: 'F', sem: { start: k(-17), end: k(95), ready: 90,
    breaks: [{ from: k(40), to: k(44) }],
    classes: [
      { name: 'Calc II', days: [1, 3, 5], time: '09:00', place: 'Math 204' },
      { name: 'Chemistry', days: [1, 3], time: '11:00', place: 'Sci 112' },
      { name: 'Biology', days: [2, 4], time: '10:30', place: 'Sci 3' },
      { name: 'World History', days: [2, 4], time: '13:30', place: 'Hum 220' },
      { name: 'Lab', days: [5], time: '08:00' } ],
    days: [{ mode: 'off', time: '07:00' }, { mode: 'auto', time: '07:00' }, { mode: 'auto', time: '07:00' }, { mode: 'auto', time: '07:00' },
      { mode: 'auto', time: '07:00' }, { mode: 'auto', time: '07:00' }, { mode: 'manual', time: '10:00' }] } }));
  const at = (n, h, m) => { const d = new Date(); d.setDate(d.getDate() + n); d.setHours(h, m, 0, 0); return d.getTime(); };
  localStorage.setItem('alarmme.log', JSON.stringify([
    { t: at(-1, 7, 31), key: k(-1), at: at(-1, 7, 30), secs: 70, first: true },
    { t: at(-2, 9, 2), key: k(-2), at: at(-2, 9, 0), secs: 95, first: true },
    { t: at(-3, 7, 41), key: k(-3), at: at(-3, 7, 30), secs: 260, first: false },
    { t: at(-4, 22, 15), key: k(-4), at: null, secs: 21, first: false, practice: true },
    { t: at(-5, 6, 34), key: k(-5), at: at(-5, 6, 30), secs: 240, first: false, sos: true } ]));
})()`);
await send('Page.reload'); await sleep(1500);
const tab = async (t) => { await js(`document.querySelector('#tabbar [data-tab="${t}"]').click()`); };
await shot('1-today');
await js(`(() => { const g = document.querySelector('#dial .grab'), r = document.getElementById('dial').getBoundingClientRect(); const ev = (t, a) => g.dispatchEvent(new PointerEvent(t, { bubbles: true, cancelable: true, pointerId: 1, clientX: r.left + r.width / 2 + r.width * 0.38 * Math.sin(a * Math.PI / 180), clientY: r.top + r.height / 2 - r.width * 0.38 * Math.cos(a * Math.PI / 180) })); ev('pointerdown', 200); ev('pointermove', 212.5); ev('pointerup', 212.5); })()`);
await sleep(900);
await shot('1g-dial-drag');
await js(`document.getElementById('miniClock').click()`);
await sleep(900);
await shot('1h-dial-mini-main');
await js(`document.getElementById('miniClock').click()`);
const dragTo = (a) => js(`(() => { const g = document.querySelector('#dial .grab'), r = document.getElementById('dial').getBoundingClientRect(); const ev = (t) => g.dispatchEvent(new PointerEvent(t, { bubbles: true, cancelable: true, pointerId: 1, clientX: r.left + r.width / 2 + r.width * 0.38 * Math.sin(${a} * Math.PI / 180), clientY: r.top + r.height / 2 - r.width * 0.38 * Math.cos(${a} * Math.PI / 180) })); ev('pointerdown'); ev('pointerup'); })()`);
await js(`document.querySelector('#dialAp [data-v="pm"]').click()`); await sleep(700); await shot('1i-sky-night');
await dragTo(172.5); await sleep(700); await shot('1j-sky-sunset');
await dragTo(30); await js(`document.querySelector('#dialAp [data-v="pm"]').click()`); await sleep(700); await shot('1k-sky-afternoon');
await js(`document.getElementById('dialCancel').click()`);
await js(`window.scrollTo(0, 800)`); await shot('1c-today-scrolled');
await js(`(() => { const c = document.getElementById('readCard'); c.querySelector('.readMore').open = true; window.scrollTo(0, c.offsetTop - 60); })()`); await shot('1f-reading');
await js(`document.querySelector('#readCard .readMore').open = false; window.scrollTo(0, 0)`);
await js(`document.getElementById('openSet').click()`); await sleep(700); await shot('1d-set-sheet');
await js(`document.querySelector('#setSheet .sheetClose').click()`); await sleep(600);
await js(`document.getElementById('wxCard').click()`); await sleep(700); await shot('1e-weather-sheet');
await js(`document.querySelector('#wxSheet .sheetClose').click()`); await sleep(600);
await tab('week'); await shot('2-week');
await tab('classes'); await shot('3-classes');
await js(`document.getElementById('addClass').click()`); await sleep(700); await shot('3b-class-sheet');
await js(`document.querySelector('#classSheet .sheetClose').click()`); await sleep(600);
await tab('settings'); await shot('4-settings');
await js(`window.scrollTo(0, document.getElementById('readThemes').getBoundingClientRect().top + scrollY - 160)`); await shot('4d-settings-reading'); await js(`window.scrollTo(0, 0)`);
await js(`document.getElementById('openLock').click()`); await sleep(700); await shot('4b-lock-sheet');
await js(`document.getElementById('clockDone').click()`); await sleep(800); await shot('4c-lock-sheet-step2');
await js(`document.querySelector('#lockSheet .sheetClose').click()`); await sleep(600);
await tab('today'); await shot('1b-today-after');
await tab('settings'); await js(`document.getElementById('test').click()`); await sleep(800); await shot('5-armed');
await sleep(10500); await shot('6-ringing');
await js(`document.getElementById('imup').click()`); await sleep(600);
await js(`(() => { const e = document.getElementById('typeInput'); e.value = 'i am up for'; e.dispatchEvent(new Event('input', { bubbles: true })); })()`);
await sleep(200); await shot('7-type-check');
await js(`(() => { const e = document.getElementById('typeInput'); e.value = document.getElementById('typeTarget').dataset.target; e.dispatchEvent(new Event('input', { bubbles: true })); })()`);
await sleep(1300); await shot('8-done');

try { await send('Browser.close'); } catch {}
ws.close(); server.close(); await sleep(500); try { edge.kill(); } catch {}
await sleep(300); try { rmSync(PROFILE, { recursive: true, force: true }); } catch {}
