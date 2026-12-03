// app.js: alarmMe. A clean alarm for a semester of classes: set it up once, get up on the first alarm.
// Screens: tabs (Today, Week, Classes, Settings) -> armed -> ringing -> check (type or camera) -> done.
// Logic lives in tested modules: semester.js (schedule), link.js (wake link), why.js (typing check),
// hop.js (camera check), sounds.js (the alarm song), weather.js (the forecast), clock.js (the dial),
// quotes.js (the morning reading), nlp.js (typed alarms), ics.js (calendar import), steps.js (walk
// check), dawn.js (gentle wake-up), radial.js (sleep cycles), briefing.js (what's said once you're up).
// This file is the screens and the alarm itself.
import { renderLevel, renderSilence, wavBlob, lineAt, LOOP, LINES, SR } from './sounds.js';
import { makeDial, makeMini, handAngles, timeAngles, glide, pointAngle, dialMinutes, nearestHalf, soonestHalf } from './clock.js';
import { skyLook, skyWord, arcPoint } from './sky.js';
import { cleanPlace, cleanUnit, cleanQuery, forecastUrl, geocodeUrl, parseGeocode, parseForecast, describe, ICONS, outlook,
  hourAt, weatherAt, dayOf, isDayAt, deg, spoken, MAX_AGE, TOO_OLD } from './weather.js';
import { THEMES, THEME_NAMES, GROUPS, GROUP_NAMES, cleanReading, pool as readingPool, pickReading, spokenReading } from './quotes.js';
import { standingCheck, HopCounter, MotionHopCounter, levelAt } from './hop.js';
import { whyProgress } from './why.js';
import { DAY_SHORT, DAY_LONG, WEEK_ORDER, dayKeyOf, dateOf, addDays, atTime, cleanSemester, cleanClass, classesOn,
  wakeFor, weekPlan, alarmOn, nextAlarm, cleanOneOffs, setOneOff, dropOneOff, wakeToday, clockAlarms, daysText,
  semesterProgress, alarmStreak, sceneTimes, LIMITS } from './semester.js';
import { wakeLink, applyLink, readLink } from './link.js';
import { parseAlarm } from './nlp.js';
import { classesFromIcs } from './ics.js';
import { StepCounter, STEPS_NEEDED } from './steps.js';
import { WINDOWS as DAWN_WINDOWS, startDawn, sunriseColor, hapticEvery } from './dawn.js';
import { lightSleep, nearLight, FALL_ASLEEP } from './radial.js';
import { briefing } from './briefing.js';

// Google's MediaPipe pose model for the camera check (loaded by the phone, cached by sw.js).
const VISION_URL = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs';
const WASM_URL = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm';
const MODEL_URL = 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';

const HOPS_NEEDED = 3;
const STAND_HOLD_MS = 1500;
const RING_MAX_AGE = 3 * 3600e3;    // a ring older than this is stale after a restart
const CALM_MS = 20000;              // typing keeps the siren low this long after each keystroke
const FIRST_ALARM_MS = 6 * 60e3;    // off within 6 min of the alarm time = up on the first alarm (backups ring at +5, +10)
const ALREADY_UP_MS = 45 * 60e3;    // a backup alarm after you passed the check stays quiet

const $ = (id) => document.getElementById(id);
const KEY = 'alarmme.v1', LOG_KEY = 'alarmme.log';
const safeJSON = (s) => { try { return JSON.parse(s); } catch { return null; } };
const state = Object.assign(
  { name: '', stopWith: 'type', ramp: 40, sirenMax: 4, dawn: 5, amber: true, facing: 'user', editedAt: 0, once: [], voice: '', lastSet: '', wx: null, wxUnit: '', reading: null, readSkip: null,
    alarmAt: null, armKey: null, ringingSince: null, ringKey: null, scheduledAt: null,
    fromWake: false, practice: false, lastDoneAt: null,
    clockSig: '', linkAt: 0, shortcutDone: false, verifiedAt: 0 }, // lock-screen setup progress
  safeJSON(localStorage.getItem(KEY)) || {});
state.sem = cleanSemester(state.sem);
state.once = cleanOneOffs(state.once); // one-time alarms (an old single one-day change becomes a list of one)
state.wx = cleanPlace(state.wx);        // where the weather is for (null: weather off)
state.wxUnit = cleanUnit(state.wxUnit, navigator.language);
state.reading = cleanReading(state.reading); // which themes, Goggins or not, read aloud or not
function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch {} }
// Any change to the schedule or settings: stamp it (so the wake link knows which copy is newer).
function stamp() { state.editedAt = Date.now(); save(); updateLink(); }
function touch() { stamp(); renderTab(); }

const spokenName = () => (state.name || '').trim();
const todayKey = () => dayKeyOf(new Date());
const fmtTime = (ms) => new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const fmtHM = (hhmm) => { const [h, m] = hhmm.split(':').map(Number); return new Date(2000, 0, 1, h, m).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); };
const fmtDate = (key) => dateOf(key).toLocaleDateString([], { month: 'short', day: 'numeric' });
const fmtDur = (secs) => { const m = Math.floor(secs / 60), s = secs % 60; return m ? `${m} min${s ? ` ${s} sec` : ''}` : `${s} sec`; };
// An element with a class and text (text is always set as text, never as HTML).
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
function fmtIn(ms) {
  if (ms < 60000) return `${Math.max(0, Math.ceil(ms / 1000))} sec`;
  const m = Math.round(ms / 60000), h = Math.floor(m / 60);
  return h ? `${h} h ${m % 60} min` : `${m} min`;
}
const dayWord = (key) => (key === todayKey() ? 'Today' : key === addDays(todayKey(), 1) ? 'Tomorrow' : DAY_LONG[dateOf(key).getDay()]);

// ---------------------------------------------------------------- screens
const SCREENS = ['setup', 'armed', 'ringing', 'challenge', 'confirm', 'walk', 'done'];
let current = 'setup';
function show(id) {
  const changed = current !== id;
  current = id;
  for (const s of SCREENS) $(s).classList.toggle('hidden', s !== id);
  document.body.classList.toggle('night', id === 'armed');
  document.body.classList.toggle('challenge', id === 'challenge');
  if (changed && id !== 'setup') replay($(id), 'enter');
  window.scrollTo(0, 0);
}
function showGate(title, text) { $('gateTitle').textContent = title; $('gateText').textContent = text || ''; $('gate').classList.remove('hidden'); }
function hideGate() { $('gate').classList.add('hidden'); }

// ---------------------------------------------------------------- sound
// The alarm is one looping song with the AI voice singing in it (sounds.js), played by one <audio>
// element: the same way Wake Up Platoon (HopUp) rings. Nothing talks while it rings: on iPhone the
// phone's own speech can take over the sound and cut the alarm off, so the phone's voice only
// speaks before (good night) and after (good morning).
// While alarmMe waits for the alarm, a silent Web Audio loop keeps sound running (no <audio>
// playing, so the lock screen doesn't show a media player). The tap that sets the alarm also
// unlocks the <audio> element, so it can start the song later without another tap; if iPhone
// still blocks it, the song plays through Web Audio instead, and only then does it ask for a tap.
// Going up a level waits for the end of the loop, so the song steps up cleanly.
const player = $('player');
let urls = null, raw = null, silence = null, silentUrl = null;
function buildSounds() {
  if (urls) return;
  raw = [0, 1, 2, 3, 4].map(renderLevel);
  urls = raw.map((s) => URL.createObjectURL(wavBlob(s)));
  silence = renderSilence();
  silentUrl = URL.createObjectURL(wavBlob(silence));
}
const audio = {
  ctx: null, src: null, idle: null, buffers: [], level: -1, want: -1, mode: 'off', usingCtx: false,
  t: 0, ctxStart: 0, timer: null, line: null, // t = seconds into the current loop
  unlock() { // only inside a tap handler
    buildSounds();
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch {} // plays with the silent switch on
    try {
      if (!this.ctx) this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      this.ctx.resume();
      const s = this.ctx.createBufferSource();
      s.buffer = this.ctx.createBuffer(1, 1, 22050); s.connect(this.ctx.destination); s.start(0);
    } catch {}
    if (this.mode === 'alarm') return;
    // Unlock the <audio> element: start it (silently) in this tap, then stop it straight away.
    player.loop = true; player.src = silentUrl;
    player.play().then(() => { if (this.mode !== 'alarm') { player.pause(); player.removeAttribute('src'); player.load(); } }).catch(() => {});
    this.keepAlive();
  },
  keepAlive() { // the silent loop while alarmMe waits
    this.mode = 'silent'; this.level = this.want = -1;
    if (!this.ctx || this.idle) return;
    try {
      const b = this.ctx.createBuffer(1, silence.length, SR); b.copyToChannel(silence, 0);
      const s = this.ctx.createBufferSource(); s.buffer = b; s.loop = true; s.connect(this.ctx.destination); s.start();
      this.idle = s;
    } catch {}
  },
  // Louder waits for the quiet end of the current loop (poll); the first start and quieter (while
  // you type the check) happen at once.
  setLevel(n) {
    buildSounds();
    this.want = n;
    if (this.mode === 'alarm' && this.level >= 0 && n >= this.level) return;
    this.start(n);
  },
  start(n) { // level n's loop, from the top
    this.mode = 'alarm'; this.level = this.want = n; this.t = 0;
    if (this.usingCtx) this.playCtx(n);
    else {
      player.loop = true; player.src = urls[n];
      player.play().then(hideGate).catch((e) => { if (e.name !== 'AbortError') this.fallback(); });
    }
    if (!this.timer) this.timer = setInterval(() => this.poll(), 120);
  },
  pos() { // seconds into the current loop
    if (this.usingCtx) return this.ctx ? (this.ctx.currentTime - this.ctxStart) % LOOP : 0;
    return player.currentTime || 0;
  },
  poll() {
    if (this.mode !== 'alarm' || this.level < 0) return;
    const t = this.pos(), wrapped = t + 0.5 < this.t;
    this.t = t;
    if (this.want > this.level && (wrapped || t >= LOOP - 0.25)) { this.start(this.want); return; }
    const line = lineAt(t); // the words on screen follow the song
    if (line !== this.line) { this.line = line; $('caption').textContent = line >= 0 ? LINES[line] : '♪'; }
  },
  fallback() { // the <audio> element was blocked: try Web Audio, otherwise ask for a tap
    const ctx = this.ctx;
    if (ctx && ctx.state === 'running') { this.usingCtx = true; this.playCtx(this.level); return; }
    if (ctx) ctx.resume().then(() => { if (ctx.state === 'running' && this.mode === 'alarm') { this.usingCtx = true; this.playCtx(this.level); hideGate(); } }).catch(() => {});
    showGate('TAP ANYWHERE', 'iPhone needs one tap to let the alarm make sound.');
  },
  playCtx(n) {
    this.stopCtx();
    const ctx = this.ctx;
    if (!this.buffers[n]) { const b = ctx.createBuffer(1, raw[n].length, SR); b.copyToChannel(raw[n], 0); this.buffers[n] = b; }
    const s = ctx.createBufferSource();
    s.buffer = this.buffers[n]; s.loop = true; s.connect(ctx.destination); s.start();
    this.src = s; this.ctxStart = ctx.currentTime;
  },
  stopCtx() { try { this.src && this.src.stop(); } catch {} this.src = null; },
  ensure() { // restart whatever should be playing (after interruptions, the camera starting, etc.)
    if (this.mode === 'alarm') {
      if (this.usingCtx) { if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {}); }
      else if (player.paused) player.play().catch((e) => { if (e.name !== 'AbortError') this.fallback(); });
    } else if (this.mode === 'silent' && this.ctx && this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
  },
  stop() {
    this.mode = 'off'; this.level = this.want = -1; this.usingCtx = false; this.line = null;
    clearInterval(this.timer); this.timer = null;
    this.stopCtx();
    try { this.idle && this.idle.stop(); } catch {} this.idle = null;
    player.pause(); player.removeAttribute('src'); player.load();
    try { navigator.mediaSession.metadata = null; } catch {}
  },
};
// Pausing from the lock screen or Control Center doesn't work while it rings.
player.addEventListener('pause', () => { if (audio.mode === 'alarm' && !audio.usingCtx) setTimeout(() => audio.ensure(), 150); });
if ('mediaSession' in navigator) {
  for (const a of ['play', 'pause', 'stop', 'seekbackward', 'seekforward', 'previoustrack', 'nexttrack', 'seekto']) {
    try { navigator.mediaSession.setActionHandler(a, () => audio.ensure()); } catch {}
  }
}

// ---------------------------------------------------------------- voice (before and after the alarm, never during)
// The phone's own voices. alarmMe picks the most natural one it can find (iPhone's Premium and
// Enhanced voices, Edge's Natural voices), or the one you chose in Settings.
const NOVELTY = /Albert|Bad News|Bahh|Bells|Boing|Bubbles|Cellos|Good News|Jester|Organ|Superstar|Trinoids|Whisper|Wobble|Zarvox|Fred|Junior|Kathy|Ralph|Grandma|Grandpa|Eddy|Flo|Reed|Rocko|Sandy|Shelley/i;
function voiceScore(v) {
  if (!/^en/i.test(v.lang) || NOVELTY.test(v.name)) return -1;
  let s = /en[-_]US/i.test(v.lang) ? 3 : /en[-_](GB|AU|CA|IE|NZ)/i.test(v.lang) ? 2 : 1;
  if (/premium/i.test(v.name)) s += 20; else if (/natural|neural/i.test(v.name)) s += 18; else if (/enhanced/i.test(v.name)) s += 15;
  else if (/google/i.test(v.name)) s += 8;
  if (/\b(Ava|Zoe|Evan|Nathan|Allison|Susan|Tom|Noelle|Joelle|Aria|Jenny|Guy|Andrew|Emma|Brian)\b/i.test(v.name)) s += 3;
  return s;
}
const speech = {
  ok: 'speechSynthesis' in window, voice: null,
  voices() { return this.ok ? speechSynthesis.getVoices().filter((v) => voiceScore(v) >= 0).sort((a, b) => voiceScore(b) - voiceScore(a)) : []; },
  pickVoice() {
    const vs = this.voices();
    this.voice = vs.find((v) => v.voiceURI === state.voice) || vs[0] || null;
  },
  say(text, { rate = 1, pitch = 1, volume = 1 } = {}) {
    if (!this.ok) return Promise.resolve();
    return new Promise((done) => {
      try {
        const u = new SpeechSynthesisUtterance(text);
        u.lang = 'en-US'; u.rate = rate; u.pitch = pitch; u.volume = volume;
        if (!this.voice) this.pickVoice();
        if (this.voice) { u.voice = this.voice; u.lang = this.voice.lang; }
        const t = setTimeout(done, 2500 + text.length * 90); // some phones never fire "end"
        u.onend = u.onerror = () => { clearTimeout(t); done(); };
        speechSynthesis.speak(u);
      } catch { done(); }
    });
  },
  run: 0, // bumped by stop(), so a queued next line knows it was cancelled
  stop() { this.run++; if (this.ok) speechSynthesis.cancel(); },
};
if (speech.ok) speechSynthesis.addEventListener?.('voiceschanged', () => { speech.pickVoice(); if (tab === 'settings') renderVoices(); });

// The class the alarm is getting you up for (null on a day with none).
const ringFirst = () => (state.ringKey ? classesOn(state.sem, dateOf(state.ringKey).getDay())[0] || null : null);
const elapsed = () => (state.ringingSince ? Date.now() - state.ringingSince : 0);
// What the phone says once you're up: today's reading first (unless you switched that off in
// Settings), a short pause, then good morning with the time, the weather and your first class.
function morningLine() {
  const fc = weather.usable(), key = state.ringKey || todayKey(), day = fc ? dayOf(fc, key) : null;
  const classes = classesOn(state.sem, dateOf(key).getDay()).map((c) => ({ name: c.name, timeText: fmtHM(c.time), place: c.place }));
  return briefing({ name: spokenName(), timeText: fmtTime(Date.now()), weatherLine: spoken(fc, Date.now(), todayKey()),
    rainPop: day ? day.pop : null, classes, streak: state.practice ? 0 : streakNow() });
}
function sayMorning() {
  speech.stop();
  const run = speech.run, r = state.reading.voice ? spokenReading(todayReading()) : '';
  const morning = () => { if (speech.run === run) speech.say(morningLine()); }; // not if Done was tapped meanwhile
  if (r) speech.say(r).then(() => setTimeout(morning, 800));
  else morning();
}

// ---------------------------------------------------------------- keep the screen on
let wakeLock = null, wakeOk = null;
async function keepAwake() {
  if (wakeLock) return true;
  if (!('wakeLock' in navigator)) { wakeOk = false; return false; }
  try { wakeLock = await navigator.wakeLock.request('screen'); wakeLock.addEventListener('release', () => { wakeLock = null; }); wakeOk = true; }
  catch { wakeOk = false; }
  return wakeOk;
}
function releaseAwake() { if (wakeLock) wakeLock.release().catch(() => {}); wakeLock = null; }

// ---------------------------------------------------------------- pose model (camera check)
let posePromise = null;
function loadPose() {
  if (!posePromise) {
    posePromise = (async () => {
      const vision = await import(VISION_URL);
      const files = await vision.FilesetResolver.forVisionTasks(WASM_URL);
      const opts = (delegate) => ({ baseOptions: { modelAssetPath: MODEL_URL, delegate }, runningMode: 'VIDEO', numPoses: 1,
        minPoseDetectionConfidence: 0.5, minPosePresenceConfidence: 0.5, minTrackingConfidence: 0.5 });
      try { return await vision.PoseLandmarker.createFromOptions(files, opts('CPU')); }
      catch { return await vision.PoseLandmarker.createFromOptions(files, opts('GPU')); }
    })();
    posePromise.catch(() => { posePromise = null; });
  }
  return posePromise;
}
const withTimeout = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);
function poseStatus() {
  const el = $('poseStatus');
  el.classList.toggle('hidden', state.stopWith !== 'hops');
  if (state.stopWith !== 'hops') return;
  el.className = 'status'; el.textContent = 'Hop checker: loading (needs internet the first time)…';
  withTimeout(loadPose(), 45000).then(() => { el.className = 'status ok'; el.textContent = 'Hop checker: ready ✓'; })
    .catch(() => { el.className = 'status bad'; el.textContent = 'Hop checker didn\'t load, so it will use a basic motion check. Connect to the internet and reopen to retry.'; });
}

// ---------------------------------------------------------------- arming (keep-open mode)
function arm(test) {
  audio.unlock();
  keepAwake().then(updateArmed);
  const next = nextAlarm(state.sem, state.once);
  if (!test && !next) { showTab('week'); $('weekNext').textContent = 'No alarm to lock in. Add classes, or turn on a day.'; return; }
  state.alarmAt = test ? Date.now() + 10000 : next.at;
  state.armKey = test ? todayKey() : next.key;
  state.ringingSince = null; state.fromWake = false; state.practice = !!test;
  save();
  if (test) speech.say('Test alarm in ten seconds.');
  else speech.say(`Alarm set for ${fmtTime(state.alarmAt)}. Good night${spokenName() ? `, ${spokenName()}` : ''}.`);
  show('armed'); updateArmed();
  if (state.stopWith === 'hops') loadPose().catch(() => {});
}
function updateArmed() {
  if (!state.alarmAt) return;
  $('armed').classList.toggle('amber', state.amber !== false);
  $('armedNow').textContent = fmtTime(Date.now());
  $('armedInfo').textContent = `Alarm ${fmtTime(state.alarmAt)} · rings in ${fmtIn(state.alarmAt - Date.now())}`;
  const c = state.armKey && !state.practice ? classesOn(state.sem, dateOf(state.armKey).getDay())[0] : null;
  $('armedClass').textContent = c ? `${c.name} at ${fmtHM(c.time)}` : '';
  $('armedClass').classList.toggle('hidden', !c);
  nightDial.set({ now: new Date(), alarmAt: state.alarmAt, sub: dialSub() });
  const fc = weather.usable(), h = !state.practice && fc ? hourAt(fc, state.alarmAt) : null;
  $('armedWx').textContent = h ? `${fmtTime(state.alarmAt)}: ${deg(h.temp)}${describe(h.code).text ? ` · ${describe(h.code).text}` : ''}` : '';
  $('armedWx').classList.toggle('hidden', !h);
  const warn = $('armedWarn');
  warn.textContent = wakeOk === false ? 'The screen may auto-lock and stop the alarm. Tap here, or set Settings › Display & Brightness › Auto-Lock › Never.' : '';
  warn.classList.toggle('hidden', wakeOk !== false);
}
function disarm() { stopDawn(); state.alarmAt = null; save(); audio.stop(); speech.stop(); releaseAwake(); show('setup'); showTab('today'); }

// ---------------------------------------------------------------- gentle wake-up (keep-open mode only)
// The last few minutes before the alarm (Settings: off, 3, 5 or 10): dawn.js's soft soundscape fades
// in, the night screen goes from black through indigo and crimson to gold, and the phone taps faster.
// Only while alarmMe is open: iPhone won't play sound from a locked page. It never holds up the
// alarm: ring() stops it first. Practice runs skip it.
let dawn = null; // { at, sound, tapAt }
const dawnMins = () => (DAWN_WINDOWS.includes(state.dawn) ? state.dawn : 0);
function stopDawn(fade = 1.2) {
  if (!dawn) return;
  try { dawn.sound && dawn.sound.stop(fade); } catch {}
  dawn = null;
  delete document.body.dataset.dawn;
  $('armed').style.background = '';
}
function runDawn(now) {
  const secs = state.practice ? 0 : dawnMins() * 60, left = state.alarmAt ? (state.alarmAt - now) / 1000 : 0;
  if (!secs || current !== 'armed' || left <= 0 || left > secs) { if (left > secs || !secs) stopDawn(); return; }
  const into = secs - left, p = into / secs;
  if (!dawn || dawn.at !== state.alarmAt) {
    stopDawn(0.2);
    let sound = null;
    try { if (audio.ctx) { audio.ctx.resume().catch(() => {}); sound = startDawn(audio.ctx, secs, into); } } catch { sound = null; }
    dawn = { at: state.alarmAt, sound, tapAt: now };
  } else if (!dawn.sound && audio.ctx && audio.ctx.state === 'running') { // reopened: sound once a tap allows it
    try { dawn.sound = startDawn(audio.ctx, secs, into); } catch {}
  }
  const color = sunriseColor(p);
  $('armed').style.background = color;
  document.body.dataset.dawn = color;
  if (!stillMotion.matches && now >= dawn.tapAt) { haptic(); dawn.tapAt = now + hapticEvery(p) * 1000; }
}

// ---------------------------------------------------------------- ringing
function ring({ key, scheduledAt }) {
  stopDawn(0.3);
  state.alarmAt = null; state.ringKey = key; state.scheduledAt = scheduledAt; state.ringingSince = Date.now();
  save(); startRinging();
}
function startRinging() {
  if (current !== 'challenge' && current !== 'confirm' && current !== 'walk') show('ringing');
  const c = ringFirst();
  $('ringClassText').textContent = c ? `${c.name} · ${fmtHM(c.time)}` : '';
  if (c && c.place) { const p = document.createElement('span'); p.className = 'ringPlace'; p.textContent = c.place; $('ringClassText').append(p); }
  $('ringClass').classList.toggle('hidden', !c);
  const fc = weather.usable(), now = Date.now(), h = weatherAt(fc, now);
  if (h) {
    const d = describe(h.code, isDayAt(fc, now, todayKey()));
    $('ringWxIcon').setAttribute('d', ICONS[d.icon]);
    $('ringWxText').textContent = `${deg(h.temp)}${d.text ? ` · ${d.text}` : ''}`;
  }
  $('ringWx').classList.toggle('hidden', !h);
  weather.refresh();
  $('caption').textContent = '';
  $('imup').textContent = state.stopWith === 'hops' ? 'I\'m up. Start the camera' : state.stopWith === 'walk' ? 'I\'m up. Start walking' : 'I\'m up';
  $('ringHelp').textContent = state.stopWith === 'hops'
    ? 'Prop the phone up and step back so it sees you head to toe, then do 3 hops.'
    : state.stopWith === 'walk' ? `Tap I'm up, then walk ${STEPS_NEEDED} steps with the phone in your hand. There is no snooze.`
    : 'Tap I\'m up, then type the check. There is no snooze.';
  speech.stop(); // nothing talks over the alarm (see sound)
  keepAwake();
  audio.line = null;
  escalate();
}
let calmUntil = 0;
function escalate() {
  if (!state.ringingSince) return;
  let lvl = Math.min(levelAt(elapsed(), state.ramp), state.sirenMax);
  const calm = (current === 'confirm' || current === 'walk') && Date.now() < calmUntil;
  if (calm) lvl = Math.min(lvl, 1);
  audio.setLevel(lvl);
  document.body.dataset.level = String(Math.max(0, audio.level)); // the screen flashes with what's playing
  showLevel(Math.max(0, audio.level));
}
// The level as pips and words, so it doesn't depend on the colour or the flashing.
const LEVEL_WORDS = ['Soft', 'Rising', 'Loud', 'Louder', 'Max'];
let shownLevel = -1;
function showLevel(n) {
  const of = Math.min(5, state.sirenMax + 1), key = n * 10 + of;
  if (key === shownLevel) return;
  shownLevel = key;
  [...$('ringPips').children].forEach((p, i) => { p.classList.toggle('on', i <= n); p.classList.toggle('hidden', i >= of); });
  const text = `Level ${n + 1} of ${of} · ${LEVEL_WORDS[n] || ''}`;
  $('ringLevelText').textContent = text;
  $('ringLevel').setAttribute('aria-label', text);
}

// ---------------------------------------------------------------- check: type it
const typeTarget = () => { const c = ringFirst(); return c ? `I am up for ${c.name}` : 'I am up and out of bed'; };
function startTypeCheck() {
  stopWalk();
  $('typeTarget').dataset.target = typeTarget();
  typedOk = [];
  $('typeInput').value = '';
  renderTyping('');
  show('confirm');
  calmUntil = Date.now() + CALM_MS;
  speech.stop();
  escalate();
  setTimeout(() => audio.ensure(), 400);
}
let typedOk = [];
function renderTyping(typed) {
  const p = whyProgress($('typeTarget').dataset.target, typed);
  const box = $('typeTarget');
  box.textContent = '';
  p.tokens.forEach((t, i) => {
    const s = document.createElement('span');
    s.textContent = t.text;
    const okNow = t.need && t.ok;
    if (okNow) s.className = typedOk[i] ? 'ok' : 'ok pop'; // a word that just turned lime pops
    box.append(s, ' ');
  });
  typedOk = p.tokens.map((t) => t.need && t.ok);
  return p;
}
$('typeInput').addEventListener('input', () => {
  if (current !== 'confirm' || !state.ringingSince) return;
  calmUntil = Date.now() + CALM_MS;
  if (renderTyping($('typeInput').value).complete) { $('typeInput').blur(); finishAlarm(); } else escalate();
});
$('typeInput').addEventListener('focus', () => { calmUntil = Date.now() + CALM_MS; escalate(); });

// ---------------------------------------------------------------- check: walk 30 steps
// steps.js counts steps from the motion sensor. iPhone asks permission first, and only inside a tap,
// so startWalk() is called straight from the I'm up tap. Walking keeps the alarm low; stop and it
// comes back. No sensor (a computer, or motion turned off): it says so, and the type check is a tap away.
const WALK_CALM_MS = 8000;
let walk = null; // { counter, on, got, timer }
function stopWalk() { if (!walk) return; window.removeEventListener('devicemotion', walk.on); clearTimeout(walk.timer); walk = null; }
function noSensor(text) { $('walkNoSensor').textContent = `${text} Tap below to type the check instead.`; $('walkNoSensor').classList.remove('hidden'); }
function startWalk() {
  stopWalk();
  const ask = typeof DeviceMotionEvent !== 'undefined' && typeof DeviceMotionEvent.requestPermission === 'function'
    ? DeviceMotionEvent.requestPermission().catch(() => 'denied') : Promise.resolve('granted'); // in the tap
  const me = (walk = { counter: new StepCounter(), got: false, timer: 0, on: null });
  show('walk');
  $('stepCount').textContent = `0/${STEPS_NEEDED}`;
  $('walkCoach').textContent = 'Hold the phone and walk. It goes quiet while you keep walking.';
  $('walkNoSensor').classList.add('hidden');
  speech.stop();
  escalate();
  setTimeout(() => audio.ensure(), 400);
  ask.then((answer) => {
    if (walk !== me) return;
    if (answer !== 'granted') { noSensor('Motion access is off for this page.'); return; }
    me.on = (e) => {
      const a = e.accelerationIncludingGravity;
      if (!a || a.x === null) return;
      me.got = true;
      const r = me.counter.update({ t: e.timeStamp, x: a.x, y: a.y, z: a.z });
      if (r.event !== 'step') return;
      $('stepCount').textContent = `${Math.min(r.steps, STEPS_NEEDED)}/${STEPS_NEEDED}`;
      replay($('stepCount'), 'bump');
      haptic();
      calmUntil = Date.now() + WALK_CALM_MS;
      escalate();
      if (r.steps >= STEPS_NEEDED) { stopWalk(); finishAlarm(); return; }
      $('walkCoach').textContent = r.steps < 5 ? 'Keep walking' : `${STEPS_NEEDED - r.steps} to go`;
    };
    window.addEventListener('devicemotion', me.on);
    me.timer = setTimeout(() => { if (walk === me && !me.got) noSensor('No motion sensor here.'); }, 3000);
  });
}

// ---------------------------------------------------------------- check: camera + 3 hops
const cam = $('cam'), view = $('view'), vctx = view.getContext('2d');
const small = document.createElement('canvas'), sctx = small.getContext('2d', { willReadFrequently: true });
let ch = null;
const REASONS = { none: 'Step back so I can see you head to toe', body: 'Step back. I need your whole body', feet: 'I can\'t see your feet. Step back or tilt the phone',
  far: 'Come a little closer', upright: 'Stand up straight', sitting: 'Standing, not sitting' };
function coach(t) { if ($('coach').textContent !== t) $('coach').textContent = t; }
function step(id, on) { $(id).classList.toggle('on', on); }
async function startCamera() {
  stopCamera();
  const stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: state.facing, width: { ideal: 640 }, height: { ideal: 480 } } });
  cam.srcObject = stream; cam.muted = true;
  await cam.play().catch(() => {});
  const t0 = Date.now();
  while (!cam.videoWidth && Date.now() - t0 < 4000) await new Promise((r) => setTimeout(r, 50));
  if (!cam.videoWidth) throw new Error('no video');
  view.width = cam.videoWidth; view.height = cam.videoHeight;
  small.width = 48; small.height = Math.max(24, Math.round((48 * cam.videoHeight) / cam.videoWidth));
}
function stopCamera() { const s = cam.srcObject; if (s) s.getTracks().forEach((t) => t.stop()); cam.srcObject = null; }
async function startChallenge() {
  show('challenge');
  $('retry').classList.add('hidden');
  $('hopCount').textContent = `0/${HOPS_NEEDED}`;
  step('stepStand', false); step('stepHop', false);
  if (ch) ch.active = false;
  const me = (ch = { active: true, phase: 'stand', standSince: 0, lastT: 0, prev: null, hop: new HopCounter(), motion: new MotionHopCounter(), mode: 'pose', pose: null, phaseStart: 0 });
  coach('Starting camera…');
  try { await startCamera(); } catch (e) {
    me.active = false;
    coach(e && e.name === 'NotAllowedError' ? 'Camera blocked. Tap "Try camera again" and press Allow.' : 'Camera didn\'t start. Tap "Try camera again".');
    $('retry').classList.remove('hidden'); audio.ensure(); return;
  }
  audio.ensure(); setTimeout(() => audio.ensure(), 800); // the camera can interrupt sound on iPhone
  if (!me.active) return;
  coach('Loading hop checker…');
  try { me.pose = await withTimeout(loadPose(), 15000); } catch { me.pose = null; }
  if (!me.active) return;
  me.mode = me.pose ? 'pose' : 'motion'; me.phaseStart = performance.now();
  requestAnimationFrame(loop);
}
function loop(t) {
  const me = ch;
  if (!me || !me.active) return;
  requestAnimationFrame(loop);
  if (cam.readyState < 2 || t - me.lastT < 33) return;
  me.lastT = t;
  const mirror = state.facing === 'user', w = view.width, h = view.height;
  vctx.save(); if (mirror) { vctx.translate(w, 0); vctx.scale(-1, 1); } vctx.drawImage(cam, 0, 0, w, h); vctx.restore();
  if (me.mode === 'pose') posePass(me, t, mirror); else motionPass(me, t);
}
function posePass(me, t, mirror) {
  let lm = null;
  try { lm = me.pose.detectForVideo(cam, t).landmarks?.[0] || null; } catch { me.mode = 'motion'; me.phaseStart = t; return; }
  if (me.phase === 'stand') {
    const st = standingCheck(lm);
    drawSkeleton(lm, mirror, st.ok); step('stepStand', st.ok);
    if (st.ok) { if (!me.standSince) me.standSince = t; const left = STAND_HOLD_MS - (t - me.standSince); if (left <= 0) gotStanding(me); else coach(`Hold still… ${Math.ceil(left / 500)}`); }
    else { me.standSince = 0; coach(REASONS[st.reason] || REASONS.none); }
  } else {
    const r = me.hop.update(lm, t);
    drawSkeleton(lm, mirror, r.tracked);
    if (r.event === 'hop') onHop(me, r.hops); else if (!r.tracked) coach('Stay in frame, head to toe'); else if (r.hops === 0) coach('Now 3 hops');
  }
}
function motionPass(me, t) {
  sctx.drawImage(cam, 0, 0, small.width, small.height);
  const d = sctx.getImageData(0, 0, small.width, small.height).data, g = new Uint8Array(d.length / 4);
  for (let i = 0; i < g.length; i++) g[i] = (d[i * 4] * 3 + d[i * 4 + 1] * 6 + d[i * 4 + 2]) / 10;
  let changed = 0;
  if (me.prev) for (let i = 0; i < g.length; i++) if (Math.abs(g[i] - me.prev[i]) > 28) changed++;
  const frac = me.prev ? changed / g.length : 0;
  me.prev = g;
  if (me.phase === 'stand') { const left = 5000 - (t - me.phaseStart); if (left > 0) coach(`Basic mode: stand back, whole body in view… ${Math.ceil(left / 1000)}`); else { step('stepStand', true); gotStanding(me); } }
  else { const r = me.motion.update(frac, t); if (r.event === 'hop') onHop(me, r.hops); else if (r.hops === 0) coach('3 hops. Pause between them'); }
}
function gotStanding(me) { me.phase = 'hop'; me.hop.reset(); me.motion.reset(); coach('Good. Now 3 hops'); haptic(); }
function onHop(me, n) {
  const el = $('hopCount');
  el.textContent = `${Math.min(n, HOPS_NEEDED)}/${HOPS_NEEDED}`;
  el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump');
  haptic();
  if (n >= HOPS_NEEDED) { me.active = false; step('stepHop', true); finishAlarm({ motion: me.mode === 'motion' }); }
  else coach(`${n}. Keep going`);
}
const BONES = [[11, 12], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28], [11, 13], [13, 15], [12, 14], [14, 16]];
function drawSkeleton(lm, mirror, good) {
  if (!lm) return;
  const w = view.width, h = view.height, P = (i) => [(mirror ? 1 - lm[i].x : lm[i].x) * w, lm[i].y * h];
  vctx.lineWidth = Math.max(3, w / 120); vctx.strokeStyle = good ? '#d6f74a' : '#ff9a1f'; vctx.fillStyle = vctx.strokeStyle;
  for (const [a, b] of BONES) {
    if ((lm[a].visibility ?? 1) < 0.4 || (lm[b].visibility ?? 1) < 0.4) continue;
    const [x1, y1] = P(a), [x2, y2] = P(b); vctx.beginPath(); vctx.moveTo(x1, y1); vctx.lineTo(x2, y2); vctx.stroke();
  }
}

// ---------------------------------------------------------------- done, streak
const loadLog = () => safeJSON(localStorage.getItem(LOG_KEY)) || [];
function addLog(entry) { const log = [entry, ...loadLog()].slice(0, 400); try { localStorage.setItem(LOG_KEY, JSON.stringify(log)); } catch {} return log; }
const firstHits = (log) => new Set(log.filter((e) => e.first).map((e) => e.key));
const streakNow = () => alarmStreak(state.sem, firstHits(loadLog()));
const streakText = (n) => (n > 1 ? `${n} alarm days in a row up on the first alarm` : n === 1 ? 'Up on the first alarm. Do it again next time to start a streak.' : '');
// The ring on the done screen: of the last 7 days that had an alarm, how many you were up on the first one.
function renderWeekRing() {
  const hits = firstHits(loadLog());
  let had = 0, up = 0;
  for (let i = 0, key = todayKey(); i < 7; i++, key = addDays(key, -1)) {
    const hit = hits.has(key);
    if (hit || alarmOn(state.sem, null, key).time) { had++; if (hit) up++; }
  }
  $('weekRing').classList.toggle('hidden', !had);
  if (!had) return;
  const c = 2 * Math.PI * 42;
  $('weekRingArc').setAttribute('stroke-dasharray', `${(c * up / had).toFixed(1)} ${c.toFixed(1)}`);
  $('weekRingArc').classList.toggle('hidden', !up);
  $('weekRingNum').textContent = `${up}/${had}`;
  $('weekRingText').textContent = `Up on the first alarm ${up} of ${had} alarm day${had === 1 ? '' : 's'}`;
}

function renderClassList(el, key, emptyText) {
  el.textContent = '';
  const list = key ? classesOn(state.sem, dateOf(key).getDay()) : [];
  if (!list.length) { const p = document.createElement('span'); p.className = 'empty'; p.textContent = emptyText; el.append(p); return; }
  for (const c of list) {
    const row = document.createElement('span'); row.className = 'classItem';
    const t = document.createElement('span'); t.className = 'classTime'; t.textContent = fmtHM(c.time);
    const n = document.createElement('span'); n.className = 'className'; n.textContent = c.name;
    row.append(t, n);
    if (c.place) { const p = document.createElement('span'); p.className = 'classPlace'; p.textContent = c.place; row.append(p); }
    el.append(row);
  }
}
function finishAlarm({ emergency = false, motion = false } = {}) {
  const rangFor = elapsed(), key = state.ringKey || todayKey();
  const first = !emergency && !state.practice && !!state.scheduledAt && Date.now() - state.scheduledAt <= FIRST_ALARM_MS;
  if (state.fromWake) state.lastDoneAt = Date.now();
  state.ringingSince = null; state.fromWake = false; save();
  stopWalk();
  speech.stop(); audio.stop(); releaseAwake();
  if (ch) ch.active = false;
  setTimeout(stopCamera, 300);
  delete document.body.dataset.level;
  const took = fmtDur(Math.round(rangFor / 1000));
  const badge = $('badge');
  // Every alarm goes in the log (Recent alarms on Today). Only real, checked mornings count for the streak.
  const entry = { t: Date.now(), key, at: state.practice ? null : state.scheduledAt || null, secs: Math.round(rangFor / 1000), first };
  if (emergency) entry.sos = true;
  if (state.practice) entry.practice = true;
  addLog(entry);
  if (emergency) {
    $('doneTitle').textContent = 'Alarm stopped.';
    $('doneInfo').textContent = `Emergency stop at ${fmtTime(Date.now())} after ${took}. It doesn't count toward your streak.`;
    badge.classList.add('hidden');
    $('streak').textContent = '';
  } else {
    $('doneTitle').textContent = `You're up${spokenName() ? `, ${spokenName()}` : ''}.`;
    $('doneInfo').textContent = `Off at ${fmtTime(Date.now())} after ${took}.${motion ? ' (Checked with the basic motion check.)' : ''}`;
    badge.textContent = state.practice ? 'Practice run' : first ? 'Up on the first alarm ✓' : 'Up, but not on the first alarm';
    badge.classList.toggle('miss', state.practice || !first);
    badge.classList.remove('hidden');
    if (state.practice) $('streak').textContent = 'Practice runs don\'t count toward your streak.';
    else $('streak').textContent = streakText(streakNow());
    setTimeout(() => { if (current === 'done') sayMorning(); }, 600); // the alarm has stopped: now the phone's voice can talk
  }
  $('streak').classList.toggle('hidden', !$('streak').textContent);
  renderWeekRing();
  $('doneCheck').classList.toggle('stop', emergency);
  replay($('doneCheck'), 'draw');
  $('doneLabel').textContent = `${dayWord(key)}'s classes`;
  renderClassList($('doneClasses'), key, 'No classes.');
  renderDoneWx(emergency ? null : key);
  renderReading($('doneRead'));
  $('ringAnyway').classList.add('hidden');
  show('done');
}
// Quiet screens for the wake link: already up (a backup alarm), or a day the Clock can't know is off.
function showQuiet(title, info, { up = false } = {}) {
  $('doneCheck').classList.toggle('stop', !up);
  replay($('doneCheck'), 'draw');
  $('doneTitle').textContent = title;
  $('doneInfo').textContent = info;
  $('badge').classList.add('hidden');
  $('streak').textContent = streakText(streakNow());
  $('streak').classList.toggle('hidden', !$('streak').textContent);
  renderWeekRing();
  $('doneLabel').textContent = 'Today\'s classes';
  renderClassList($('doneClasses'), todayKey(), 'No classes today.');
  renderDoneWx(todayKey());
  renderReading($('doneRead'));
  $('ringAnyway').classList.remove('hidden');
  show('done');
}
// The weather card on the done screen: now, today's high and low, and what to bring.
function renderDoneWx(key) {
  const fc = key ? weather.usable() : null, now = Date.now();
  const h = weatherAt(fc, now);
  $('doneWx').classList.toggle('hidden', !h);
  if (!h) return;
  const d = describe(h.code, isDayAt(fc, now, key)), day = dayOf(fc, key), o = outlook(fc, now, key);
  $('doneWxIcon').setAttribute('d', ICONS[d.icon]);
  $('doneWxTemp').textContent = deg(h.temp);
  $('doneWxText').textContent = d.text || 'Now';
  $('doneWxHiLo').textContent = day ? `H ${deg(day.hi)}  L ${deg(day.lo)}${day.pop !== null ? `  ·  ${day.pop}% rain` : ''}` : '';
  $('doneWxTip').textContent = (o && o.advice) || '';
  $('doneWxTip').classList.toggle('hidden', !(o && o.advice));
}
const QUIET = {
  break: ['Break day.', 'No classes, so alarmMe is staying quiet.'],
  after: ['The semester is over.', 'alarmMe is staying quiet. Delete your Clock alarms, or set up next semester in Classes.'],
  before: ['The semester hasn\'t started.', 'alarmMe is staying quiet until the first day.'],
  skipped: ['Skipped today.', 'Today\'s alarm is skipped.'],
};

// ---------------------------------------------------------------- tabs
let tab = 'today';
const TABS = ['today', 'week', 'classes', 'settings'];
function showTab(name) {
  const changed = tab !== name;
  if (changed) setDoneText = '';
  tab = name;
  for (const t of TABS) $(`tab-${t}`).classList.toggle('hidden', t !== name);
  for (const b of $('tabbar').querySelectorAll('button')) b.classList.toggle('on', b.dataset.tab === name);
  $('tabInk').style.transform = `translateX(${TABS.indexOf(name) * 100}%)`;
  if (changed) replay($(`tab-${name}`), 'enter');
  renderTab();
  window.scrollTo(0, 0);
}
function renderTab() {
  if (tab === 'today') renderToday();
  if (tab === 'week') renderWeek();
  if (tab === 'classes') renderClasses();
  if (tab === 'settings') renderSettings();
  renderLockStatus();
}
$('tabbar').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) showTab(b.dataset.tab); });
$('weekCard').addEventListener('click', () => showTab('week'));
// Restarts a CSS animation class on an element.
function replay(el, cls) { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); }

// ---------------------------------------------------------------- feel: ripples and haptic taps
// iPhone has no vibration API for web pages. On iOS 18+, tapping a hidden "switch" checkbox gives a
// light haptic tick; elsewhere navigator.vibrate does it. Both fail silently where unsupported.
const haptic = (() => {
  let label = null;
  return () => {
    try {
      if (navigator.vibrate) { if (!navigator.userActivation || navigator.userActivation.hasBeenActive) navigator.vibrate(8); return; } // before any tap it's blocked (and logged) anyway
      if (!label) {
        label = document.createElement('label');
        label.setAttribute('aria-hidden', 'true');
        label.style.cssText = 'position:fixed;left:-99px;top:0;width:1px;height:1px;overflow:hidden;';
        const input = document.createElement('input');
        input.type = 'checkbox'; input.setAttribute('switch', ''); input.tabIndex = -1;
        label.append(input); document.body.append(label);
      }
      label.click();
    } catch {}
  };
})();
const PRESSABLE = '.big, .ghost, .ringBtn, .copy, .chipBtn, .seg button, .dayPick button, .dayChips button, .themePick button, .classRow, .tabbar button, .chipDel, .statusChip, .weekCard, .wxCard, .wxResults button, .sheetClose, .toggle';
document.addEventListener('pointerdown', (e) => {
  const b = e.target.closest(PRESSABLE);
  if (!b || b.disabled) return;
  const r = b.getBoundingClientRect(), d = Math.max(r.width, r.height);
  const s = document.createElement('span');
  s.className = 'ripple';
  s.style.width = s.style.height = `${d}px`;
  s.style.left = `${e.clientX - r.left - d / 2}px`;
  s.style.top = `${e.clientY - r.top - d / 2}px`;
  b.append(s);
  s.addEventListener('animationend', () => s.remove());
  setTimeout(() => s.remove(), 900);
  haptic();
}, { passive: true });
document.addEventListener('touchstart', () => {}, { passive: true }); // lets :active styles show on iPhone

// ---------------------------------------------------------------- sheets
let openSheetId = null;
function openSheet(id) {
  if (openSheetId) closeSheet();
  openSheetId = id;
  $(id).classList.add('open');
  document.body.classList.add('sheetOpen');
}
function closeSheet() {
  if (!openSheetId) return;
  $(openSheetId).classList.remove('open');
  document.body.classList.remove('sheetOpen');
  openSheetId = null;
  renderTab();
}
for (const s of document.querySelectorAll('.sheet')) {
  s.addEventListener('click', (e) => { if (e.target === s || e.target.closest('[data-close]')) closeSheet(); });
}
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeSheet(); });

// Time and date fields save when you leave them (or press Enter), not on every change: browsers
// report a change as soon as the first number is picked, and saving then (and redrawing) would
// close the field halfway through setting the time. iPhone's time wheel saves when it closes.
function onCommit(input, saveValue) {
  let was = input.value;
  input.addEventListener('focus', () => { was = input.value; });
  const commit = () => { if (input.value && input.value !== was) { was = input.value; saveValue(input.value); } };
  input.addEventListener('blur', commit);
  input.addEventListener('change', () => { if (document.activeElement !== input) commit(); });
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') input.blur(); });
}
const setIfIdle = (input, v) => { if (document.activeElement !== input) input.value = v; }; // never under your finger

// TODAY: the clock (a watch dial: hands, an alarm hand at the next alarm, a lime arc for the time
// left to sleep, the weather in the small dial at 6), the next alarm, Set an alarm (a sheet: today
// unless you pick another day; just that day unless you add it to your week), the weather, the next
// 7 days (tap: Week) and recent alarms.
// A one-time alarm replaces that date's usual alarm. It isn't part of the wake link, so it doesn't
// make the link out of date.
const dial = makeDial($('dial'), { id: 'dayDial', drag: true });
const nightDial = makeDial($('nightDial'), { id: 'nightDial', seconds: false });
const stillMotion = matchMedia('(prefers-reduced-motion: reduce)');
let clockAlarmAt = null, clockSub = null, clockRaf = 0;
const dialSub = () => clockSub || { label: DAY_SHORT[new Date().getDay()].toUpperCase() };
// While you set an alarm on the dial, its hour and minute hands glide to that time (and back after),
// the sky under the clock moves its sun or moon to that time (sky.js), and the small clock in the corner
// keeps the time now. Tap the small clock to make it the main one: then the big hands always show
// the time now and the small clock shows the alarm (state.face = 'time').
const mini = makeMini($('mini'));
const shown = { h: null, m: null }; // where the big hands are drawn
let clockT = 0;
const timeFace = () => state.face === 'time';
function drawClock(t = performance.now()) {
  const now = new Date(), real = handAngles(now), still = stillMotion.matches;
  const setting = !!dialDraft && !timeFace();
  const want = setting ? timeAngles(dialDraft.mins) : real;
  const dt = clockT ? Math.min(0.05, Math.max(0, (t - clockT) / 1000)) : 0.016;
  clockT = t;
  const k = still || shown.h == null ? 1 : 1 - Math.exp(-dt * 11);
  shown.h = glide(shown.h ?? want.h, want.h, k); shown.m = glide(shown.m ?? want.m, want.m, k);
  const alarm = dialDraft ? timeAngles(dialDraft.mins) : clockAlarmAt ? timeAngles(new Date(clockAlarmAt).getHours() * 60 + new Date(clockAlarmAt).getMinutes()) : null;
  mini.set(timeFace() && alarm ? alarm : real);
  $('dial').classList.toggle('setting', setting);
  dial.set({ now, alarmAt: clockAlarmAt, sub: dialSub(), hands: shown });
}
function renderMini() {
  const alarm = timeFace() && (dialDraft || clockAlarmAt);
  $('miniLabel').textContent = alarm ? 'Alarm' : 'Now';
  $('miniClock').classList.toggle('alarm', !!alarm);
  $('miniClock').setAttribute('aria-pressed', String(timeFace()));
  $('miniClock').setAttribute('aria-label', timeFace() ? 'Small clock: your alarm. The big clock shows the time now. Tap to swap them.' : 'Small clock: the time now. The big clock\'s hands move to the alarm you set. Tap to make this the main clock.');
}
$('miniClock').addEventListener('click', () => { state.face = timeFace() ? 'alarm' : 'time'; save(); haptic(); renderMini(); drawClock(); });
// The seconds hand sweeps (every frame) while Today is on screen; with Reduce Motion it ticks once a second.
function clockFrame() {
  clockRaf = 0;
  if (document.hidden || current !== 'setup' || tab !== 'today' || openSheetId || stillMotion.matches) return;
  drawClock();
  clockRaf = requestAnimationFrame(clockFrame);
}
function startClock() { drawClock(); if (!clockRaf && !stillMotion.matches) clockRaf = requestAnimationFrame(clockFrame); }
const splitClock = (s) => { const m = /^([\d:.]+)\s*(.*)$/.exec(s); return m ? [m[1], m[2]] : [s, '']; };
function renderReadout() {
  const now = new Date(), [hm, ap] = splitClock(fmtTime(now.getTime()));
  if ($('nowTime').textContent === hm && $('nowDate').textContent) return;
  $('nowTime').textContent = hm; $('nowAp').textContent = ap;
  $('nowDate').textContent = `${now.toLocaleDateString([], { weekday: 'long' })} · ${now.toLocaleDateString([], { month: 'short', day: 'numeric' })}`;
  $('dial').setAttribute('aria-label', `Clock: ${fmtTime(now.getTime())}${clockAlarmAt ? `. The alarm hand points at ${fmtTime(clockAlarmAt)}` : ''}`);
}

const draft = { offset: 0, week: false }; // offset: 0 = today … 6
let setDoneText = '';                      // "✓ Set: …" on Today after setting an alarm
function draftDay() { // the date the new alarm is for: a time already gone today means tomorrow
  const time = $('newTime').value || '07:00', picked = addDays(todayKey(), draft.offset);
  const passed = draft.offset === 0 && atTime(picked, time) <= Date.now();
  return { key: passed ? addDays(picked, 1) : picked, time, passed };
}
const onDay = (key) => { const w = dayWord(key); return w === 'Today' || w === 'Tomorrow' ? w.toLowerCase() : w; };
function renderSetCard() {
  const d = draftDay(), dow = dateOf(d.key).getDay(), shown = fmtHM(d.time);
  if ($('newTimeText').textContent !== shown) { $('newTimeText').textContent = shown; replay($('newTimeText'), 'tick'); }
  const box = $('newDays');
  if (!box.children.length) {
    for (let i = 0; i < 7; i++) {
      const b = el('button');
      b.type = 'button';
      b.addEventListener('click', () => { draft.offset = i; renderSetCard(); });
      box.append(b);
    }
  }
  [...box.children].forEach((b, i) => {
    const key = addDays(todayKey(), i);
    b.textContent = i === 0 ? 'Today' : DAY_SHORT[dateOf(key).getDay()];
    b.setAttribute('aria-label', i === 0 ? 'Today' : `${DAY_LONG[dateOf(key).getDay()]} ${fmtDate(key)}`);
    b.classList.toggle('on', i === draft.offset); b.setAttribute('aria-pressed', String(i === draft.offset));
  });
  $('addWeek').setAttribute('aria-pressed', String(draft.week));
  $('addWeekText').textContent = `Add to my week · every ${DAY_LONG[dow]}`;
  $('setAlarm').textContent = typed && !typed.r.error ? 'Set this alarm' : d.passed ? 'Set for tomorrow' : 'Set alarm';
  const usual = draft.week ? wakeFor(state.sem, dow) : alarmOn(state.sem, state.once, d.key);
  const instead = usual.time && usual.time !== d.time ? ` Instead of ${draft.week ? 'the' : 'that day\'s'} ${fmtHM(usual.time)}.` : '';
  if (!$('setSheet').classList.contains('typedOn')) showSleep('setSleep', atTime(d.key, d.time));
  $('setNote').textContent = (d.passed ? `${shown} has passed today, so it rings tomorrow.` : `Rings ${onDay(d.key)} at ${shown}, in ${fmtIn(atTime(d.key, d.time) - Date.now())}.`)
    + (draft.week ? ` Then every ${DAY_LONG[dow]}.` : '') + instead;
}
// Typed alarms (nlp.js): "fri 7am", "in 20 min", "45 min before my first class", "every weekday at 7".
// The text is only ever parsed and shown as text. A good parse is set by Set alarm or Enter.
let typed = null; // { text, r }: the last parse of what's in the field
function typedSummary(r) {
  if (r.kind === 'weekly') return `${daysText(r.days)} at ${fmtHM(r.time)}, every week`;
  const w = dayWord(r.key), dow = dateOf(r.key).getDay();
  const day = w === 'Today' || w === 'Tomorrow' ? `${DAY_LONG[dow]} (${w.toLowerCase()})` : DAY_LONG[dow];
  return `${day}, ${fmtDate(r.key)} at ${fmtHM(r.time)} · in ${fmtIn(atTime(r.key, r.time) - Date.now())}${r.before ? ` · ${r.before.mins} min before your first class` : ''}`;
}
function readTyped() {
  const text = $('typedAlarm').value.trim(), note = $('typedNote');
  typed = text ? { text, r: parseAlarm(text, { now: new Date(), firstClass: (dow) => classesOn(state.sem, dow)[0]?.time || null }) } : null;
  note.classList.toggle('hidden', !typed);
  note.classList.toggle('bad', !!(typed && typed.r.error));
  note.textContent = !typed ? '' : typed.r.error ? typed.r.error : `✓ ${typedSummary(typed.r)}`;
  const good = !!(typed && !typed.r.error);
  $('setAlarm').textContent = good ? 'Set this alarm' : draftDay().passed ? 'Set for tomorrow' : 'Set alarm';
  $('setSheet').classList.toggle('typedOn', good); // the wheel's day, week and note step aside for what was typed
  if (good) showSleep('setSleep', typed.r.kind === 'once' ? atTime(typed.r.key, typed.r.time) : null);
  else renderSetCard();
}
function setTyped() { // true when the typed alarm was set (or refused); false when the field is empty
  readTyped();
  if (!typed) return false;
  const r = typed.r;
  if (r.error) { replay($('typedNote'), 'shake'); return true; }
  if (r.kind === 'weekly') {
    for (const d of r.days) state.sem.days[d] = { mode: 'manual', time: r.time };
    state.lastSet = r.time;
    stamp();
    const hint = lockState().clockMade ? ' Update your Clock alarms to match (Settings › Lock-screen alarm).' : '';
    setDoneText = `✓ Set: ${daysText(r.days)} at ${fmtHM(r.time)}, every week.${hint}`;
  } else setDoneText = `✓ Set: ${onDay(r.key)} at ${fmtHM(r.time)}.${setOnce({ key: r.key, time: r.time })}`;
  $('typedAlarm').value = ''; typed = null;
  closeSheet();
  replay($('nextCard'), 'flash');
  return true;
}
$('typedAlarm').addEventListener('input', readTyped);
$('typedAlarm').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); setTyped(); } });

$('openSet').addEventListener('click', () => {
  draft.offset = 0; draft.week = false;
  $('typedAlarm').value = ''; readTyped();
  $('newTime').value = state.lastSet || '07:00';
  renderSetCard();
  openSheet('setSheet');
});
$('newTime').addEventListener('input', renderSetCard);  // only redraws the text beside it,
$('newTime').addEventListener('change', renderSetCard); // never the field you're setting
$('addWeek').addEventListener('click', () => { draft.week = !draft.week; renderSetCard(); });
$('setAlarm').addEventListener('click', () => {
  if (setTyped()) return; // something typed: that's the alarm
  const d = draftDay(), dow = dateOf(d.key).getDay();
  state.lastSet = d.time;
  let hint;
  if (draft.week) {
    state.sem.days[dow] = { mode: 'manual', time: d.time };
    state.once = dropOneOff(state.once, d.key);
    stamp();
    hint = lockState().clockMade ? ' Update your Clock alarms to match (Settings › Lock-screen alarm).' : '';
  } else {
    hint = setOnce(d);
  }
  setDoneText = `✓ Set: ${onDay(d.key)} at ${fmtHM(d.time)}${draft.week ? `, then every ${DAY_LONG[dow]}` : ''}.${hint}`;
  draft.week = false;
  closeSheet();
  replay($('nextCard'), 'flash');
});

// Sets a one-time alarm for d = { key, time }. Returns the note about ringing while the phone is locked.
function setOnce(d) {
  const dow = dateOf(d.key).getDay();
  state.lastSet = d.time;
  state.once = setOneOff(state.once, d.key, d.time);
  save();
  const inClock = lockState().clockMade && clockAlarms(state.sem).some((a) => a.time === d.time && a.days.includes(dow));
  return inClock ? '' : ` With the phone locked it rings through a Clock alarm: make a one-time Clock alarm for ${fmtHM(d.time)}, or use Lock in for tonight (Settings).`;
}

// Drag the rim of the clock to set an alarm, in 5-minute steps. The dial is 12 hours, so the time
// starts as whichever of AM or PM comes round sooner; dragging past 12 flips it, and so does the
// AM/PM switch on the card. Nothing is set until you tap Set alarm.
let dialDraft = null; // { mins }: minutes of the day
const hhmm = (mins) => `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;
function draftNext() {
  const time = hhmm(dialDraft.mins);
  let key = todayKey();
  if (atTime(key, time) <= Date.now()) key = addDays(key, 1);
  return { at: atTime(key, time), key, time, draft: true };
}
function dialDrag(e) {
  const r = $('dial').getBoundingClientRect(), now = new Date();
  const pos = dialMinutes(pointAngle(r.left + r.width / 2, r.top + r.height / 2, e.clientX, e.clientY));
  const mins = dialDraft ? nearestHalf(pos, dialDraft.mins) : soonestHalf(pos, now.getHours() * 60 + now.getMinutes());
  if (dialDraft && dialDraft.mins === mins) return;
  dialDraft = { mins };
  setDoneText = '';
  haptic();
  renderToday();
}
if (dial.grab) {
  let dragging = false;
  const end = () => { dragging = false; };
  dial.grab.addEventListener('pointerdown', (e) => { dragging = true; try { dial.grab.setPointerCapture(e.pointerId); } catch { /* fine without */ } e.preventDefault(); dialDrag(e); });
  dial.grab.addEventListener('pointermove', (e) => { if (dragging) dialDrag(e); });
  dial.grab.addEventListener('pointerup', end);
  dial.grab.addEventListener('pointercancel', end);
  dial.grab.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false }); // the rim drags the alarm, not the page
}
$('dialAp').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b || !dialDraft) return;
  dialDraft = { mins: (dialDraft.mins % 720) + (b.dataset.v === 'pm' ? 720 : 0) };
  haptic();
  renderToday();
});
$('dialCancel').addEventListener('click', () => { dialDraft = null; renderToday(); });
$('dialOk').addEventListener('click', () => {
  if (!dialDraft) return;
  const d = draftNext();
  dialDraft = null;
  setDoneText = `✓ Set: ${onDay(d.key)} at ${fmtHM(d.time)}.${setOnce(d)}`;
  renderToday();
  replay($('nextCard'), 'flash');
});

// Sleep cycles (radial.js): if you fell asleep about 15 minutes from now, does this alarm come near
// the end of a 90-minute cycle (lighter sleep, easier to wake)? An estimate: a web page can't read sleep.
function sleepHint(wakeAt) {
  const now = Date.now(), left = wakeAt - now;
  if (!(left >= 3 * 3600e3 && left <= 12 * 3600e3)) return ''; // under 3 h is a nap: cycles don't mean much
  const minsOf = (ms) => { const d = new Date(ms); return d.getHours() * 60 + d.getMinutes(); };
  const bed = minsOf(now), hit = nearLight(bed, minsOf(wakeAt));
  if (hit) return `About ${hit.cycles} sleep cycles (${Math.round(hit.sleep / 6) / 10} h) if you're asleep in ${FALL_ASLEEP} min: a good point to wake. An estimate.`;
  const marks = lightSleep(bed, [2, 3, 4, 5, 6, 7]).map((l) => now + (FALL_ASLEEP + l.sleep) * 60e3);
  const before = marks.filter((t) => t < wakeAt).pop(), after = marks.find((t) => t > wakeAt);
  const pick = [before, after].filter(Boolean).map((t) => fmtTime(Math.round(t / 300e3) * 300e3));
  return pick.length ? `Mid-cycle if you're asleep in ${FALL_ASLEEP} min. Lighter sleep around ${pick.join(' or ')}. An estimate.` : '';
}
function showSleep(id, wakeAt) { const t = wakeAt ? sleepHint(wakeAt) : ''; $(id).textContent = t; $(id).classList.toggle('hidden', !t); }

// The sky on the next-alarm card: the sun or moon where it is at the alarm's time of day (it moves as
// you drag the clock: the sun reddens as it sets on the right, then night falls and the moon rises),
// and how long until you're up.
function renderArc(next) {
  const left = next ? next.at - Date.now() : 0, on = !!next && left > 0 && left <= 24 * 3600e3;
  $('nightArc').classList.toggle('hidden', !on);
  if (!on) return;
  const d = new Date(next.at), mins = d.getHours() * 60 + d.getMinutes(), look = skyLook(mins), [x, y] = arcPoint(look.t);
  $('nightArc').dataset.body = look.body;
  $(look.body === 'sun' ? 'skySun' : 'skyMoon').style.transform = `translate(${x}px, ${y}px)`;
  $('skyFill').style.fill = look.sky;
  $('skySun').style.color = look.sun;
  $('skyRays').style.opacity = String(look.rays);
  $('skyStars').style.opacity = String(look.stars);
  $('arcPhase').textContent = skyWord(mins);
  $('arcText').textContent = `${fmtIn(left)} until you're up`;
  $('arcWake').textContent = fmtTime(next.at);
}
function renderToday() {
  state.once = cleanOneOffs(state.once);
  const real = nextAlarm(state.sem, state.once);
  const next = dialDraft ? draftNext() : real; // while you drag the clock, the card shows the alarm you're making
  clockAlarmAt = next ? next.at : null;
  const prog = semesterProgress(state.sem);
  $('nextCard').classList.toggle('none', !next);
  if (next) {
    const why = next.draft ? 'Not set yet. Tap Set alarm to keep it.' : next.once ? 'One-time alarm' : next.first && next.source === 'class' ? `${next.first.name} at ${fmtHM(next.first.time)}${next.first.place ? ` · ${next.first.place}` : ''}` : next.source === 'manual' ? 'Set by hand' : '';
    $('nextTime').textContent = fmtTime(next.at);
    $('nextDay').textContent = dayWord(next.key);
    $('nextIn').textContent = `in ${fmtIn(next.at - Date.now())}`;
    $('nextInfo').textContent = why;
  } else {
    $('nextTime').textContent = 'No alarm';
    $('nextDay').textContent = ''; $('nextIn').textContent = '';
    $('nextInfo').textContent = prog.state === 'after' && state.sem.classes.length ? 'The semester is over. Set an alarm below.' : 'Set one below, or add your classes.';
  }
  renderArc(next);
  $('nextLabel').textContent = dialDraft ? 'New alarm' : 'Next alarm';
  $('nextCard').classList.toggle('drafting', !!dialDraft);
  $('dialSet').classList.toggle('hidden', !dialDraft);
  showSleep('sleepHint', dialDraft && next ? next.at : null);
  $('dialHint').classList.toggle('hidden', !!dialDraft);
  renderMini();
  if (stillMotion.matches) drawClock();
  if (dialDraft) for (const b of $('dialAp').children) b.classList.toggle('on', (b.dataset.v === 'pm') === (dialDraft.mins >= 720));
  $('nextRemove').classList.toggle('hidden', !(next && next.once));
  $('nextRemove').dataset.day = next && next.once ? next.key : '';
  $('setDone').textContent = setDoneText;
  $('setDone').classList.toggle('hidden', !setDoneText);
  $('weekCardNote').textContent = prog.state === 'during' ? `Week ${prog.week} of ${prog.weeks}` : prog.state === 'before' ? `Starts ${fmtDate(state.sem.start)}` : 'Semester over';
  renderReadout();
  renderWeather();
  renderReading($('readCard'));
  startClock();
  renderStrip(real);
  renderRecent();
}
$('nextRemove').addEventListener('click', () => { state.once = dropOneOff(state.once, $('nextRemove').dataset.day); setDoneText = ''; save(); renderTab(); });

// ---------------------------------------------------------------- the morning reading
// One reading a day (the same on Today and the done screen), picked at random from the themes you
// chose; "Another one" picks another at random for the rest of the day. None repeats until you've
// had them all (state.readSeen). The story behind it opens on a tap.
function newReading() {
  const seen = Array.isArray(state.readSeen) ? state.readSeen.filter((id) => typeof id === 'string').slice(-400) : [];
  const q = pickReading(state.reading, seen);
  const list = readingPool(state.reading);
  state.readSeen = list.every((x) => x.id === q.id || seen.includes(x.id)) ? [q.id] : [...seen, q.id]; // all had: start again
  state.readPick = { day: todayKey(), id: q.id };
  save();
  return q;
}
function todayReading() {
  const p = state.readPick;
  const q = p && p.day === todayKey() ? readingPool(state.reading).find((x) => x.id === p.id) : null;
  return q || newReading();
}
function renderReading(card, turn = false) {
  if (!card.firstElementChild) {
    card.append($('readTpl').content.cloneNode(true));
    card.querySelector('.readNext').addEventListener('click', () => {
      newReading();
      renderReading(card, true);
    });
  }
  const q = todayReading(), get = (c) => card.querySelector(c);
  if (card.dataset.id === q.id && !turn) return; // keep it as it is (and open, if you opened it)
  card.dataset.id = q.id;
  card.classList.toggle('practice', !!q.practice);
  get('.readTheme').textContent = `${q.practice ? 'Practice · ' : ''}${THEME_NAMES[q.theme]}`;
  get('.readPractice').textContent = q.practice || '';
  get('.readPractice').classList.toggle('hidden', !q.practice);
  get('.readQuote').textContent = q.quote;
  get('.readWho').textContent = `${q.who} · ${q.source}`;
  get('.readStory').textContent = q.story;
  get('.readCredit').textContent = q.credit || (q.practice ? 'In our words, from his book' : '');
  const link = get('.readLink');
  if (q.url) link.href = q.url; else link.removeAttribute('href');
  link.classList.toggle('hidden', !q.url);
  if (turn) replay(card, 'turn');
}
// Two rows of chips: themes, and who the readings come from. At least one of each stays on.
function renderReadSettings() {
  for (const [boxId, key, all, names] of [['readThemes', 'themes', THEMES, THEME_NAMES], ['readGroups', 'groups', GROUPS, GROUP_NAMES]]) {
    const box = $(boxId);
    if (!box.children.length) {
      for (const v of all) {
        const b = el('button', '', names[v]);
        b.type = 'button'; b.dataset.v = v;
        b.addEventListener('click', () => {
          const list = state.reading[key], on = list.includes(v);
          if (on && list.length === 1) { replay(b, 'shake'); return; } // keep at least one
          state.reading = cleanReading({ ...state.reading, [key]: on ? list.filter((x) => x !== v) : [...list, v] });
          save(); renderReadSettings();
        });
        box.append(b);
      }
    }
    for (const b of box.children) { const on = state.reading[key].includes(b.dataset.v); b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); }
  }
  $('readVoice').setAttribute('aria-pressed', String(state.reading.voice));
}
$('readVoice').addEventListener('click', () => { state.reading = cleanReading({ ...state.reading, voice: !state.reading.voice }); save(); renderReadSettings(); });

// ---------------------------------------------------------------- weather
// Open-Meteo, only once you pick a place (your location, or a town you search). The forecast is
// kept on the phone (alarmme.wx), fetched again after 30 minutes, and never holds up the alarm:
// with no internet alarmMe shows the last one it got (for up to 36 hours) or none.
const WX_KEY = 'alarmme.wx';
async function getJSON(url) {
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 9000);
  try {
    const r = await fetch(url, { signal: ctl.signal, cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer' });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return await r.json();
  } finally { clearTimeout(t); }
}
const samePlace = (a, b) => !!a && !!b && a.lat === b.lat && a.lon === b.lon;
const weather = {
  fc: null, busy: false, again: false, tried: 0, failed: false,
  load() {
    const c = safeJSON(localStorage.getItem(WX_KEY));
    this.fc = c && c.fc && samePlace(c, state.wx) && c.fc.unit === state.wxUnit && Array.isArray(c.fc.hours) && Array.isArray(c.fc.days) && c.fc.now ? c.fc : null;
  },
  usable() { return state.wx && this.fc && Date.now() - this.fc.at < TOO_OLD ? this.fc : null; },
  async refresh(force = false) {
    if (!state.wx) return;
    if (this.busy) { if (force) this.again = true; return; } // a new place or unit: fetch again when this one is back
    const now = Date.now();
    if (!force && ((this.fc && now - this.fc.at < MAX_AGE) || now - this.tried < 2 * 60e3)) return;
    this.busy = true; this.tried = now;
    const place = state.wx, unit = state.wxUnit;
    if (!this.fc) renderWeather();
    try {
      const fc = parseForecast(await getJSON(forecastUrl(place, unit)), unit);
      if (!fc) throw new Error('unreadable forecast');
      if (samePlace(place, state.wx) && unit === state.wxUnit) { // not changed while it loaded
        this.fc = fc; this.failed = false;
        try { localStorage.setItem(WX_KEY, JSON.stringify({ lat: place.lat, lon: place.lon, fc })); } catch {}
      }
    } catch { this.failed = true; }
    this.busy = false;
    const again = this.again;
    this.again = false;
    renderWeather(true);
    if (again) this.refresh(true);
  },
};
const fmtAgo = (ms) => (ms < 3600e3 ? `${Math.max(1, Math.round(ms / 60e3))} min` : ms < 86400e3 ? `${Math.round(ms / 3600e3)} h` : `${Math.round(ms / 86400e3)} d`);
function renderWeather(arrived = false) {
  const fc = weather.usable(), now = Date.now(), card = $('wxCard');
  clockSub = fc ? { icon: ICONS[describe(fc.now.code, fc.now.day).icon], text: deg(fc.now.temp) } : null;
  card.classList.toggle('empty', !state.wx);
  card.classList.toggle('stale', !!fc && now - fc.at > 3 * 3600e3);
  const wake = $('wxWake');
  wake.textContent = '';
  if (!state.wx) {
    $('wxLabel').textContent = 'Weather'; $('wxAge').textContent = '';
    $('wxIconPath').setAttribute('d', ICONS.partly);
    $('wxTemp').textContent = '';
    $('wxText').textContent = 'Add your local weather';
    $('wxHiLo').textContent = 'The forecast for when your alarm rings';
  } else if (!fc) {
    $('wxLabel').textContent = `Weather · ${state.wx.name}`; $('wxAge').textContent = '';
    $('wxIconPath').setAttribute('d', ICONS.cloud);
    $('wxTemp').textContent = '--°';
    $('wxText').textContent = weather.failed && !weather.busy ? 'No forecast right now' : 'Getting the forecast…';
    $('wxHiLo').textContent = weather.failed && !weather.busy ? 'Tap to try again, or change the place' : '';
  } else {
    const d = describe(fc.now.code, fc.now.day), day = dayOf(fc, todayKey());
    $('wxLabel').textContent = `Weather · ${state.wx.name}`;
    $('wxAge').textContent = now - fc.at > 90 * 60e3 ? `${fmtAgo(now - fc.at)} ago` : '';
    $('wxIconPath').setAttribute('d', ICONS[d.icon]);
    $('wxTemp').textContent = deg(fc.now.temp);
    $('wxText').textContent = d.text || 'Now';
    $('wxHiLo').textContent = day ? `H ${deg(day.hi)}  L ${deg(day.lo)}${day.pop !== null ? `  ·  ${day.pop}% rain` : ''}` : '';
    const next = nextAlarm(state.sem, state.once), o = next ? outlook(fc, next.at, next.key) : null;
    const wet = o && ['rain', 'ice', 'snow', 'storm'].includes(describe(o.code).kind); // "light rain" already says it
    if (o) wake.append(el('b', '', `At your ${fmtTime(next.at)} alarm`), `${deg(o.temp)}${o.text ? `, ${o.text.toLowerCase()}` : ''}${!wet && o.pop >= 30 ? `, ${o.pop}% chance of rain` : ''}.${o.advice ? ` ${o.advice}` : ''}`);
  }
  if (arrived && fc) replay(card, 'arrive');
  $('wxStatus').dataset.state = state.wx ? 'on' : 'off';
  $('wxStatusText').textContent = state.wx ? `${state.wx.name} · °${state.wxUnit}` : 'Off';
  $('wxSettings').textContent = state.wx ? 'Change place or units' : 'Choose a place';
  if (openSheetId === 'wxSheet') renderWxSheet();
  if (current === 'armed') updateArmed();
  if (current === 'setup' && tab === 'today') drawClock();
}
function renderWxSheet() {
  $('wxShowing').classList.toggle('hidden', !state.wx);
  $('wxPlaceName').textContent = state.wx ? state.wx.name : '';
  $('wxOff').classList.toggle('hidden', !state.wx);
  for (const b of $('wxUnit').querySelectorAll('button')) b.classList.toggle('on', b.dataset.v === state.wxUnit);
}
function openWxSheet() {
  $('wxResults').textContent = ''; $('wxNote').textContent = '';
  renderWxSheet();
  openSheet('wxSheet');
}
function setPlace(p) {
  state.wx = cleanPlace(p);
  weather.fc = null; weather.failed = false;
  save();
  weather.refresh(true);
  closeSheet();
}
$('wxCard').addEventListener('click', () => { if (state.wx && weather.failed) weather.refresh(true); openWxSheet(); });
$('wxSettings').addEventListener('click', openWxSheet);
$('wxHere').addEventListener('click', () => {
  const note = $('wxNote');
  if (!navigator.geolocation) { note.textContent = 'This browser can\'t share your location. Search for your town instead.'; return; }
  note.textContent = 'Finding where you are…';
  navigator.geolocation.getCurrentPosition(
    (pos) => setPlace({ name: 'My location', lat: pos.coords.latitude, lon: pos.coords.longitude }),
    (err) => { note.textContent = err && err.code === 1 ? 'Location is off for this site. Search for your town instead.' : 'Couldn\'t find your location. Search for your town instead.'; },
    { enableHighAccuracy: false, timeout: 15000, maximumAge: 30 * 60e3 });
});
$('wxForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const q = cleanQuery($('wxQuery').value), list = $('wxResults'), note = $('wxNote');
  list.textContent = '';
  if (q.length < 2) { note.textContent = 'Type the name of your town or city.'; return; }
  $('wxQuery').blur();
  note.textContent = 'Searching…';
  let found;
  try { found = parseGeocode(await getJSON(geocodeUrl(q))); } catch { note.textContent = 'Couldn\'t search just now. Check the internet connection and try again.'; return; }
  note.textContent = found.length ? '' : `No town called "${q}". Try another spelling, or a bigger town nearby.`;
  for (const r of found) {
    const b = el('button', '', r.label);
    b.type = 'button';
    b.addEventListener('click', () => setPlace(r));
    list.append(b);
  }
});
$('wxUnit').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b || b.dataset.v === state.wxUnit) return;
  state.wxUnit = b.dataset.v; weather.fc = null; save();
  renderWxSheet(); weather.refresh(true);
});
$('wxOff').addEventListener('click', () => {
  state.wx = null; weather.fc = null; weather.failed = false;
  try { localStorage.removeItem(WX_KEY); } catch {}
  save(); closeSheet(); renderWeather();
});
// "7:30 AM" -> ["7:30", "AM"]; a 24-hour clock has no second part.
const splitTime = (hhmm) => { const s = fmtHM(hhmm), m = /^([\d:.]+)\s*(.*)$/.exec(s); return m ? [m[1], m[2]] : [s, '']; };
function renderStrip(next) {
  const box = $('weekStrip'), today = todayKey(), now = Date.now();
  box.textContent = '';
  for (let i = 0; i < 7; i++) {
    const key = addDays(today, i), a = alarmOn(state.sem, state.once, key);
    const cell = el('span', 'stripDay');
    cell.classList.toggle('today', i === 0);
    cell.classList.toggle('next', !!next && next.key === key);
    cell.classList.toggle('off', !a.time);
    cell.classList.toggle('past', !!a.time && atTime(key, a.time) <= now);
    cell.classList.toggle('once', !!a.once && !!a.time);
    const [hm, ap] = a.time ? splitTime(a.time) : [a.reason === 'break' ? 'Break' : 'Off', ''];
    cell.append(el('span', 'stripName', DAY_SHORT[dateOf(key).getDay()]), el('span', 'stripTime', hm), el('span', 'stripAp', ap));
    cell.title = `${DAY_LONG[dateOf(key).getDay()]}: ${a.time ? fmtHM(a.time) : 'no alarm'}`;
    box.append(cell);
  }
}
function renderRecent() {
  const log = loadLog().slice(0, 6), box = $('recentList');
  const n = streakNow();
  $('streakNote').textContent = n ? `${n}-day streak` : '';
  box.textContent = '';
  if (!log.length) { box.append(el('p', 'empty', 'Nothing yet. Every alarm you turn off shows up here.')); return; }
  for (const e of log) {
    if (!e || typeof e.t !== 'number' || typeof e.key !== 'string') continue;
    const row = el('div', 'recentRow'), text = el('div', 'recentText');
    const when = e.key === todayKey() ? 'Today' : e.key === addDays(todayKey(), -1) ? 'Yesterday' : `${DAY_SHORT[dateOf(e.key).getDay()]} ${fmtDate(e.key)}`;
    const secs = Math.max(0, Math.round(e.secs || 0)), rang = secs < 60 ? `${secs}s` : `${Math.floor(secs / 60)}m ${secs % 60}s`;
    text.append(el('span', 'recentMain', `${e.sos ? 'Stopped' : 'Up'} at ${fmtTime(e.t)}`), el('span', 'recentSub', e.at ? `${when} · ${fmtTime(e.at)} alarm` : when));
    const [cls, label] = e.practice ? ['test', 'Test'] : e.sos ? ['sos', 'Emergency'] : e.first ? ['first', 'First alarm ✓'] : ['late', 'Late'];
    const side = el('div', 'recentSide');
    side.append(el('span', `tag ${cls}`, label), el('span', 'recentRang', `rang ${rang}`));
    row.append(text, side);
    box.append(row);
  }
}
$('lockChip').addEventListener('click', () => openLockSheet());

// WEEK: seven rows, made once and updated in place, so a redraw never closes a time you're setting.
const weekRows = [];
function makeDayRow(dow) {
  const row = el('div', 'dayRow'), text = el('div', 'dayText'), sub = el('span', 'daySub');
  text.append(el('span', 'dayName', DAY_LONG[dow]), sub);
  const time = el('input');
  time.type = 'time'; time.setAttribute('aria-label', `${DAY_LONG[dow]} alarm time`);
  onCommit(time, (v) => { state.sem.days[dow] = { mode: 'manual', time: v }; touch(); });
  const tog = el('button', 'toggle');
  tog.type = 'button'; tog.setAttribute('aria-label', `${DAY_LONG[dow]} alarm on`);
  tog.addEventListener('click', () => {
    const d = state.sem.days[dow], on = !!wakeFor(state.sem, dow).time;
    state.sem.days[dow] = on ? { ...d, mode: 'off' } : { ...d, mode: classesOn(state.sem, dow).length ? 'auto' : 'manual' };
    // flip the switch first so its knob springs across, then redraw the week
    tog.setAttribute('aria-pressed', String(!on));
    setTimeout(touch, 220);
  });
  row.append(text, time, tog);
  $('weekRows').append(row);
  return { dow, row, sub, time, tog };
}
function renderWeek() {
  $('ready').value = String(state.sem.ready);
  state.once = cleanOneOffs(state.once);
  const ones = state.once.filter((o) => o.time), list = $('oneOffRows');
  list.textContent = '';
  for (const o of ones) {
    const row = el('div', 'oneOffRow');
    const del = el('button', 'chipDel', 'Remove');
    del.type = 'button';
    del.addEventListener('click', () => { state.once = dropOneOff(state.once, o.day); save(); renderTab(); });
    row.append(el('span', '', `${dayWord(o.day)} ${fmtDate(o.day)} · ${fmtHM(o.time)}`), del);
    list.append(row);
  }
  $('oneOffCard').classList.toggle('hidden', !ones.length);
  if (!weekRows.length) for (const dow of WEEK_ORDER) weekRows.push(makeDayRow(dow));
  for (const r of weekRows) {
    const d = state.sem.days[r.dow], w = wakeFor(state.sem, r.dow);
    r.row.classList.toggle('off', !w.time);
    r.sub.textContent = '';
    const tag = { class: 'AUTO', manual: 'BY HAND', off: 'OFF' }[w.source];
    if (tag) r.sub.append(el('b', '', tag), ' · ');
    r.sub.append(w.first ? `${w.first.name} ${fmtHM(w.first.time)}` : 'No classes');
    setIfIdle(r.time, w.time || d.time);
    r.tog.setAttribute('aria-pressed', String(!!w.time));
  }
  const count = weekPlan(state.sem).filter((p) => p.time).length;
  $('weekSummary').textContent = `${count} alarm${count === 1 ? '' : 's'} a week`;
  const next = nextAlarm(state.sem, state.once);
  $('weekNext').textContent = next ? `Next: ${DAY_LONG[next.day]} ${fmtDate(next.key)} at ${fmtTime(next.at)}.` : 'No alarms coming up.';
}
$('ready').addEventListener('change', () => { state.sem.ready = Number($('ready').value); state.sem = cleanSemester(state.sem); touch(); });
$('resetWeek').addEventListener('click', () => { state.sem.days = state.sem.days.map((d) => ({ ...d, mode: 'auto' })); touch(); });

// CLASSES
let editing = null;                 // id of the class being edited, or null when adding
let formDays = [];
function renderClasses() {
  setIfIdle($('semStart'), state.sem.start);
  setIfIdle($('semEnd'), state.sem.end);
  const prog = semesterProgress(state.sem);
  $('semSummary').textContent = `${prog.weeks} weeks`;
  const rows = $('classRows');
  rows.textContent = '';
  const sorted = [...state.sem.classes].sort((a, b) => Math.min(...a.days.map((d) => (d + 6) % 7)) - Math.min(...b.days.map((d) => (d + 6) % 7)) || a.time.localeCompare(b.time));
  for (const c of sorted) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'classRow';
    const text = document.createElement('span'); text.className = 'dayText';
    const n = document.createElement('span'); n.className = 'className'; n.textContent = c.name;
    const s = document.createElement('span'); s.className = 'daySub'; s.textContent = `${daysText(c.days)} · ${fmtHM(c.time)}${c.place ? ` · ${c.place}` : ''}`;
    text.append(n, s);
    b.append(text);
    b.addEventListener('click', () => openClassSheet(c));
    rows.append(b);
  }
  rows.classList.toggle('hidden', !sorted.length);
  $('noClasses').classList.toggle('hidden', !!sorted.length);
  $('addClass').textContent = sorted.length ? '+ Add another class' : '+ Add your first class';
  const br = $('breakRows');
  br.textContent = '';
  for (const k of state.sem.breaks) {
    const row = document.createElement('div'); row.className = 'breakRow';
    const t = document.createElement('span'); t.textContent = k.from === k.to ? fmtDate(k.from) : `${fmtDate(k.from)} – ${fmtDate(k.to)}`;
    const del = document.createElement('button'); del.type = 'button'; del.className = 'chipDel'; del.textContent = 'Remove';
    del.addEventListener('click', () => { state.sem.breaks = state.sem.breaks.filter((x) => x !== k); touch(); });
    row.append(t, del); br.append(row);
  }
}
function renderDayPick(popped = null) {
  const box = $('classDays');
  box.textContent = '';
  for (const dow of WEEK_ORDER) {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = DAY_SHORT[dow].slice(0, 2); b.setAttribute('aria-label', DAY_LONG[dow]);
    b.classList.toggle('on', formDays.includes(dow)); b.setAttribute('aria-pressed', String(formDays.includes(dow)));
    if (dow === popped) b.classList.add('pop');
    b.addEventListener('click', () => { formDays = formDays.includes(dow) ? formDays.filter((x) => x !== dow) : [...formDays, dow]; renderDayPick(dow); });
    box.append(b);
  }
}
// The class sheet: c = a class to edit, or nothing to add one.
function openClassSheet(c = null) {
  editing = c ? c.id : null;
  formDays = c ? [...c.days] : [];
  $('className').value = c ? c.name : '';
  $('classTime').value = c ? c.time : ($('classTime').value || '09:00');
  $('classPlace').value = c ? c.place : '';
  $('classFormTitle').textContent = c ? 'Edit class' : 'Add a class';
  $('classSave').textContent = c ? 'Save class' : 'Add class';
  $('classDelete').classList.toggle('hidden', !c);
  $('classNote').classList.add('hidden');
  renderDayPick();
  openSheet('classSheet');
}
$('addClass').addEventListener('click', () => openClassSheet());
$('classSave').addEventListener('click', () => {
  const c = cleanClass({ id: editing || undefined, name: $('className').value, days: formDays, time: $('classTime').value, place: $('classPlace').value });
  const problem = !c.name ? 'Give the class a name.' : !c.days.length ? 'Pick at least one day.' : !editing && state.sem.classes.length >= LIMITS.classes ? `Up to ${LIMITS.classes} classes.` : '';
  if (problem) { $('classNote').textContent = problem; $('classNote').classList.remove('hidden'); replay($('classNote'), 'shake'); return; }
  state.sem.classes = editing ? state.sem.classes.map((x) => (x.id === editing ? c : x)) : [...state.sem.classes, c];
  editing = null;
  stamp(); closeSheet();
});
$('classDelete').addEventListener('click', () => { state.sem.classes = state.sem.classes.filter((x) => x.id !== editing); editing = null; stamp(); closeSheet(); });
// Import classes from a calendar file (ics.js). Read on the phone; nothing is uploaded. Classes already
// here (same name and time) are skipped; everything goes through cleanClass and the class limit.
const ICS_MAX_BYTES = 2 * 1024 * 1024;
let icsFound = [];
const sameClass = (a, b) => a.name.trim().toLowerCase() === b.name.trim().toLowerCase() && a.time === b.time;
function showIcs(note, list = []) {
  icsFound = list;
  $('icsPreview').classList.remove('hidden');
  $('icsNote').textContent = note;
  const rows = $('icsRows');
  rows.textContent = '';
  for (const c of list) {
    const row = el('div', 'icsRow'); // not a classRow: these aren't tappable yet
    const text = el('span', 'dayText');
    text.append(el('span', 'className', c.name), el('span', 'daySub', `${daysText(c.days)} · ${fmtHM(c.time)}${c.place ? ` · ${c.place}` : ''}`));
    row.append(text); rows.append(row);
  }
  $('icsAdd').classList.toggle('hidden', !list.length);
  $('icsAdd').textContent = `Add ${list.length} class${list.length === 1 ? '' : 'es'}`;
}
function hideIcs() { icsFound = []; $('icsPreview').classList.add('hidden'); $('icsFile').value = ''; }
async function readIcs(file) {
  if (!file) return;
  if (file.size > ICS_MAX_BYTES) { showIcs('That file is too big for a class calendar (over 2 MB). Export just this semester.'); return; }
  let text = '';
  try { text = await file.text(); } catch { showIcs('alarmMe couldn\'t read that file.'); return; }
  const found = classesFromIcs(text).map((c) => cleanClass(c)).filter((c) => c.name && c.days.length);
  const fresh = found.filter((c) => !state.sem.classes.some((x) => sameClass(x, c)));
  const skipped = found.length - fresh.length;
  if (!found.length) { showIcs('No weekly classes found. In your school portal or calendar app, export the semester\'s class schedule as .ics (repeating weekly events), then import it here.'); return; }
  if (!fresh.length) { showIcs(`All ${found.length} class${found.length === 1 ? ' is' : 'es are'} already here.`); return; }
  showIcs(`Found ${fresh.length} class${fresh.length === 1 ? '' : 'es'}${skipped ? ` (${skipped} already here, skipped)` : ''}. Check them, then add:`, fresh);
}
$('importIcs').addEventListener('click', () => $('icsFile').click());
$('icsFile').addEventListener('change', () => readIcs($('icsFile').files[0]));
$('icsCancel').addEventListener('click', hideIcs);
$('icsAdd').addEventListener('click', () => {
  const room = Math.max(0, LIMITS.classes - state.sem.classes.length), add = icsFound.slice(0, room), left = icsFound.length - add.length;
  state.sem.classes = [...state.sem.classes, ...add];
  hideIcs();
  stamp(); renderTab();
  if (left) showIcs(`Added ${add.length}. ${left} left out: up to ${LIMITS.classes} classes.`);
});

for (const id of ['semStart', 'semEnd']) {
  onCommit($(id), () => {
    state.sem = cleanSemester({ ...state.sem, start: $('semStart').value || state.sem.start, end: $('semEnd').value || state.sem.end });
    touch();
  });
}
$('breakAdd').addEventListener('click', () => {
  const from = $('breakFrom').value, to = $('breakTo').value || from;
  if (!from) return;
  state.sem = cleanSemester({ ...state.sem, breaks: [...state.sem.breaks, { from, to }] });
  $('breakFrom').value = ''; $('breakTo').value = '';
  touch();
});

// SETTINGS
function renderSettings() {
  $('name').value = state.name;
  for (const b of $('stopWith').querySelectorAll('button')) b.classList.toggle('on', b.dataset.v === state.stopWith);
  $('stopNote').textContent = state.stopWith === 'hops'
    ? 'Prop the phone up, stand back so it sees you head to toe, do 3 hops. Runs on the phone; works offline after the first load.'
    : state.stopWith === 'walk' ? `Walk ${STEPS_NEEDED} steps holding the phone. It counts with the motion sensor (iPhone asks once). Shaking doesn't count. No sensor? You can type the check instead.`
    : `Type a short line, like "I am up for ${state.sem.classes[0]?.name || 'Calc II'}". Small typos are fine.`;
  $('sirenMax').value = String(state.sirenMax);
  $('ramp').value = String(state.ramp);
  const dp = $('dawnPick');
  if (!dp.children.length) for (const m of DAWN_WINDOWS) { const b = el('button', '', m ? `${m} min` : 'Off'); b.type = 'button'; b.dataset.v = String(m); dp.append(b); }
  for (const b of dp.children) { const on = Number(b.dataset.v) === dawnMins(); b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); }
  $('amberNight').setAttribute('aria-pressed', String(state.amber !== false));
  $('dawnNote').textContent = dawnMins()
    ? `For the last ${dawnMins()} minutes, soft sounds fade in, the screen turns from night to sunrise and the phone taps faster. Only while alarmMe stays open on screen; then the alarm rings as usual.`
    : 'No gentle wake-up: the alarm just rings.';
  renderReadSettings();
  renderVoices();
}
// The voice list, most natural first. "Best available" follows whatever voices the phone has.
function renderVoices() {
  const sel = $('voicePick'), vs = speech.voices();
  sel.textContent = '';
  const auto = el('option', '', vs[0] ? `Best available (${vs[0].name})` : 'Best available');
  auto.value = '';
  sel.append(auto);
  for (const v of vs) { const o = el('option', '', `${v.name}${v.localService ? '' : ' (online)'}`); o.value = v.voiceURI; sel.append(o); }
  sel.value = vs.some((v) => v.voiceURI === state.voice) ? state.voice : '';
}
$('voicePick').addEventListener('change', () => { state.voice = $('voicePick').value; save(); speech.pickVoice(); sayMorning(); });
$('voiceTest').addEventListener('click', () => { speech.pickVoice(); sayMorning(); });
$('name').addEventListener('change', () => { state.name = $('name').value.replace(/\s+/g, ' ').trim().slice(0, 24); touch(); });
$('stopWith').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; state.stopWith = b.dataset.v; touch(); poseStatus(); });
$('dawnPick').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; state.dawn = Number(b.dataset.v); save(); renderSettings(); });
$('amberNight').addEventListener('click', () => { state.amber = state.amber === false; save(); renderSettings(); });
$('sirenMax').addEventListener('change', () => { state.sirenMax = Number($('sirenMax').value); touch(); });
$('ramp').addEventListener('change', () => { state.ramp = Number($('ramp').value); touch(); });

// ---------------------------------------------------------------- lock-screen setup
// Four steps: classes, the Clock alarms, the Shortcut (with a current link), and a test that ticks
// itself when the wake link opens alarmMe. The status shows on Today and in Settings.
const SCENE_LEAD = 15; // minutes of smart-light sunrise before each Clock alarm
const clockSig = () => clockAlarms(state.sem).map((a) => `${a.time}:${a.days.join('')}`).join('|');
function lockState() {
  const alarms = clockAlarms(state.sem);
  const classes = state.sem.classes.length > 0 && alarms.length > 0;
  const clockMade = !!state.clockSig;
  const clockCurrent = clockMade && state.clockSig === clockSig();
  const linkCurrent = !!state.linkAt && state.linkAt >= (state.editedAt || 0);
  const shortcut = !!state.shortcutDone;
  const tested = !!state.verifiedAt;
  const steps = { classes, clock: clockCurrent, shortcut: shortcut && linkCurrent, test: tested };
  const done = Object.values(steps).filter(Boolean).length;
  let status = 'setup', text = `Lock-screen alarm: set up (${done} of 4)`;
  if (clockMade && !clockCurrent) { status = 'stale'; text = 'Alarm times changed: update Clock'; }
  else if (shortcut && !linkCurrent) { status = 'stale'; text = 'Schedule changed: copy your link again'; }
  else if (done === 4) { status = 'ready'; text = 'Lock-screen alarm ready'; }
  return { steps, done, status, text, alarms, clockMade, clockCurrent, shortcut, linkCurrent };
}
function renderLockStatus() {
  const s = lockState();
  $('lockChip').dataset.state = s.status; $('lockChipText').textContent = s.text;
  $('lockChip').classList.toggle('hidden', s.status === 'ready'); // on Today only while it needs you
  $('lockStatus').dataset.state = s.status; $('lockStatusText').textContent = s.text;
  $('openLock').textContent = s.status === 'ready' ? 'Review setup' : s.status === 'stale' ? 'Fix it' : s.done ? 'Continue setup' : 'Set up';
  if (openSheetId === 'lockSheet') renderLockSheet(s);
}
function renderLockSheet(s = lockState()) {
  $('lockBar').style.width = `${(s.done / 4) * 100}%`;
  const firstOpen = ['classes', 'clock', 'shortcut', 'test'].find((k) => !s.steps[k]);
  for (const [k, id] of [['classes', 'stepClasses'], ['clock', 'stepClock'], ['shortcut', 'stepShortcut'], ['test', 'stepTest']]) {
    $(id).classList.toggle('done', !!s.steps[k]);
    $(id).classList.toggle('current', k === firstOpen);
  }
  $('stepClock').classList.toggle('warn', s.clockMade && !s.clockCurrent);
  $('stepShortcut').classList.toggle('warn', s.shortcut && !s.linkCurrent);
  const nc = state.sem.classes.length;
  $('stepClassesText').textContent = nc ? `${nc} class${nc === 1 ? '' : 'es'}, ${s.alarms.length} alarm time${s.alarms.length === 1 ? '' : 's'} a week.` : 'Your alarms come from your classes.';
  $('goClasses').classList.toggle('hidden', !!nc);
  const list = $('clockList');
  list.textContent = '';
  if (!s.alarms.length) { const li = document.createElement('li'); li.textContent = 'Add your classes first. Your Clock alarms appear here.'; list.append(li); }
  for (const a of s.alarms) {
    const li = document.createElement('li');
    const t = document.createElement('span'); t.className = 't'; t.textContent = fmtHM(a.time);
    const d = document.createElement('span'); d.className = 'd'; d.textContent = daysText(a.days);
    const b = document.createElement('span'); b.className = 'b'; b.textContent = `Backups ${a.backups.map(fmtHM).join(' and ')}, same days`;
    li.append(t, d, b); list.append(li);
  }
  // Optional smart-light scenes, 15 min before each Clock alarm (semester.js sceneTimes); not a setup step.
  const scenes = sceneTimes(s.alarms, SCENE_LEAD), sl = $('sceneList');
  sl.textContent = '';
  for (const sc of scenes) {
    const li = el('li');
    li.append(el('span', 't', fmtHM(sc.time)), el('span', 'd', daysText(sc.days)), el('span', 'b', `For the ${fmtHM(sc.alarm)} alarm`));
    sl.append(li);
  }
  $('sceneBox').classList.toggle('hidden', !scenes.length);
  $('clockChanged').classList.toggle('hidden', !(s.clockMade && !s.clockCurrent));
  $('clockDone').textContent = s.clockCurrent ? 'Made ✓' : s.clockMade ? 'I updated them' : 'I made them';
  $('clockDone').disabled = !s.alarms.length;
  $('linkStale').classList.toggle('hidden', !(s.shortcut && !s.linkCurrent));
  $('shortcutDone').textContent = s.shortcut && s.linkCurrent ? 'Added ✓' : s.shortcut ? 'I pasted the new link' : 'I added it';
  $('stepTestText').className = `status${state.verifiedAt ? ' ok' : ''}`;
  $('stepTestText').textContent = state.verifiedAt
    ? `Worked ✓ ${new Date(state.verifiedAt).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' })}`
    : 'Not tested yet.';
  const homeScreen = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
  $('standaloneNote').classList.toggle('hidden', !homeScreen);
  updateLink();
}
function openLockSheet() { renderLockSheet(); openSheet('lockSheet'); }
$('openLock').addEventListener('click', openLockSheet);
$('goClasses').addEventListener('click', () => { closeSheet(); showTab('classes'); });
$('clockDone').addEventListener('click', () => { state.clockSig = clockSig(); save(); renderLockStatus(); });
$('shortcutDone').addEventListener('click', () => { state.shortcutDone = true; if (!state.linkAt || state.linkAt < state.editedAt) state.linkAt = state.editedAt; save(); renderLockStatus(); });

// The wake link: this copy of alarmMe's address plus the whole setup.
const OWN_HOST = /(^|\.)github\.io$|^localhost$|^127\.0\.0\.1$/.test(location.hostname);
function updateLink() { $('wakeLink').value = wakeLink(`${location.origin}${location.pathname}`, state); }
$('copyLink').addEventListener('click', () => {
  const input = $('wakeLink'), btn = $('copyLink');
  state.linkAt = state.editedAt || Date.now(); save(); // this copy matches the schedule as it is now
  const ok = () => { btn.textContent = 'Copied ✓'; setTimeout(() => { btn.textContent = 'Copy'; }, 2000); renderLockStatus(); };
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(input.value).then(ok, () => { input.select(); ok(); });
  else { input.select(); try { document.execCommand('copy'); } catch {} ok(); }
});

function wipeAll() {
  for (const k of [KEY, LOG_KEY, WX_KEY]) localStorage.removeItem(k);
  weather.fc = null;
  Object.assign(state, { name: '', stopWith: 'type', ramp: 40, sirenMax: 4, dawn: 5, amber: true, once: [], voice: '', lastSet: '', wx: null, wxUnit: cleanUnit('', navigator.language), reading: cleanReading(null), readSkip: null,
    sem: cleanSemester(null), editedAt: Date.now(),
    clockSig: '', linkAt: 0, shortcutDone: false, verifiedAt: 0 });
  save(); renderTab(); renderWeather();
  $('wipeNote').textContent = 'Deleted. alarmMe is back to a blank semester.';
}

// ---------------------------------------------------------------- wiring
function makeHold(el, ms, onDone) {
  let timer = null;
  el.style.setProperty('--hold', `${ms}ms`);
  el.addEventListener('pointerdown', (e) => { e.preventDefault(); el.classList.add('holding'); haptic(); timer = setTimeout(() => { el.classList.remove('holding'); haptic(); onDone(); }, ms); });
  for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) el.addEventListener(ev, () => { el.classList.remove('holding'); clearTimeout(timer); });
  el.addEventListener('contextmenu', (e) => e.preventDefault());
}
makeHold($('disarm'), 1500, disarm);
for (const id of ['sosRing', 'sosHop', 'sosType', 'sosWalk']) makeHold($(id), 5000, () => { if (state.ringingSince) finishAlarm({ emergency: true }); });
makeHold($('wipe'), 3000, wipeAll);
$('arm').addEventListener('click', () => arm(false));
$('test').addEventListener('click', () => arm(true));
$('imup').addEventListener('click', () => {
  audio.ensure();
  if (state.stopWith === 'hops') startChallenge(); else if (state.stopWith === 'walk') startWalk(); else startTypeCheck();
});
$('walkType').addEventListener('click', () => { audio.ensure(); startTypeCheck(); });
$('retry').addEventListener('click', () => { audio.ensure(); startChallenge(); });
$('flip').addEventListener('click', () => { state.facing = state.facing === 'user' ? 'environment' : 'user'; save(); audio.ensure(); startChallenge(); });
$('back').addEventListener('click', () => { speech.stop(); show('setup'); showTab('today'); });
$('ringAnyway').addEventListener('click', () => {
  state.lastDoneAt = null; state.fromWake = true; state.practice = true; save();
  audio.unlock();
  ring({ key: todayKey(), scheduledAt: null });
});
$('armed').addEventListener('click', (e) => { if (e.target.closest('#disarm')) return; keepAwake().then(updateArmed); audio.ensure(); });
$('gate').addEventListener('click', () => {
  hideGate(); audio.unlock(); keepAwake().then(updateArmed);
  if (state.ringingSince) { audio.level = -1; escalate(); } else if (state.alarmAt) { show('armed'); updateArmed(); }
});
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  if (state.alarmAt || state.ringingSince) keepAwake().then(updateArmed);
  audio.ensure(); tick(); weather.refresh();
});

function tick() {
  const now = Date.now();
  if (current === 'setup' && tab === 'today') { renderReadout(); startClock(); }
  if (new Date(now).getSeconds() === 30) weather.refresh(); // once a minute; it only fetches every 30 min
  if (current === 'ringing') $('ringNow').textContent = fmtTime(now);
  if (current === 'setup' && tab === 'today' && !openSheetId && new Date(now).getSeconds() === 0) renderToday();
  if (state.alarmAt) { if (now >= state.alarmAt) ring({ key: state.armKey || todayKey(), scheduledAt: state.practice ? null : state.alarmAt }); else if (current === 'armed') { updateArmed(); runDawn(now); } }
  if (state.ringingSince) { escalate(); audio.ensure(); }
}

function boot() {
  document.body.classList.toggle('preview', !OWN_HOST);
  const params = new URLSearchParams(location.search);
  const wake = params.has('wake');
  const carried = wake ? readLink(params) : null;
  applyLink(state, params); // the link's setup, if it's newer than this copy's
  // The Shortcut just opened alarmMe: the chain works. The link in it is current only if it carries
  // the latest schedule (an old link still opens the app, but with old classes).
  if (wake) { state.verifiedAt = Date.now(); if (carried) state.linkAt = Math.max(state.linkAt || 0, carried.editedAt); }
  if (location.search) { save(); history.replaceState(null, '', location.pathname); }
  weather.load();
  showTab('today');
  weather.refresh();
  poseStatus();
  const now = Date.now();
  if (wake) {
    state.alarmAt = null; state.fromWake = true; state.practice = false; save();
    const w = wakeToday(state.sem, state.once, new Date(now));
    if (state.lastDoneAt && now - state.lastDoneAt < ALREADY_UP_MS) {
      showQuiet('You\'re already up.', `You turned alarmMe off at ${fmtTime(state.lastDoneAt)}. Your Clock backups still ring unless you switch them off there.`, { up: true });
    } else if (state.ringingSince && now - state.ringingSince < RING_MAX_AGE) startRinging();
    else if (!w.ring) showQuiet(...QUIET[w.reason]);
    else ring({ key: w.key, scheduledAt: w.scheduledAt }); // sound needs one tap first (iPhone); the gate asks
  } else if (state.ringingSince && now - state.ringingSince < RING_MAX_AGE) {
    startRinging();
  } else if (state.alarmAt && now >= state.alarmAt && now - state.alarmAt < RING_MAX_AGE) {
    ring({ key: state.armKey || todayKey(), scheduledAt: state.practice ? null : state.alarmAt });
  } else if (state.alarmAt && now < state.alarmAt) {
    show('armed'); updateArmed();
    showGate('TAP TO KEEP YOUR ALARM ON', 'alarmMe restarted. iPhone needs one tap before it can make sound later.');
  } else {
    state.alarmAt = null; state.ringingSince = null; save();
    show('setup');
  }
  setInterval(tick, 1000);
  tick();
  // Build the alarm sounds while nothing is happening, so the tap that arms or rings doesn't wait.
  (window.requestIdleCallback || ((f) => setTimeout(f, 1500)))(() => { try { buildSounds(); } catch {} });
  // Offline copy of every app file (sw.js), so alarmMe opens and rings with no internet.
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
}
boot();
