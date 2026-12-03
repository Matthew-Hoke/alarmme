// sw.js: makes alarmMe open with no internet, and keeps a copy of the pose AI files
// (from cdn.jsdelivr.net and storage.googleapis.com) so the hop check works offline.
// Every file the app loads must be in FILES: test/offline.test.mjs checks that it is.
// Change SHELL's version whenever FILES or any app file changes, so phones fetch the new copy.
const SHELL = 'alarmme-shell-v13';
const CDN = 'alarmme-cdn-v1';
const FILES = ['./', 'index.html', 'style.css', 'motion.css', 'manifest.webmanifest',
  'app.js', 'semester.js', 'link.js', 'why.js', 'hop.js', 'sounds.js', 'song.js', 'vocals.js', 'clock.js', 'liquid.js', 'weather.js', 'quotes.js',
  'nlp.js', 'ics.js', 'steps.js', 'dawn.js', 'radial.js', 'briefing.js',
  'fonts/bitter-latin.woff', 'icons/icon.svg', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png'];
const CDN_HOSTS = ['cdn.jsdelivr.net', 'storage.googleapis.com'];
// Same versions as app.js. Fetched at install so the hop check also works after a reopen with no internet.
const MP = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
const CDN_FILES = [`${MP}/vision_bundle.mjs`, `${MP}/wasm/vision_wasm_internal.js`, `${MP}/wasm/vision_wasm_internal.wasm`,
  'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task'];
// App files try the network first (to pick up updates) but never wait longer than this before
// using the saved copy: a weak signal at 6 AM must not hold up the alarm.
const NET_WAIT_MS = 3000;

self.addEventListener('install', (e) => {
  e.waitUntil(Promise.all([
    caches.open(SHELL).then((c) => c.addAll(FILES)),
    caches.open(CDN).then((c) => Promise.allSettled(CDN_FILES.map((u) => c.match(u).then((hit) => hit || c.add(u))))),
  ]).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k !== SHELL && k !== CDN).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

function fromNetwork(req) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('slow network')), NET_WAIT_MS);
    fetch(req).then((res) => {
      clearTimeout(timer);
      if (res.ok) { const copy = res.clone(); caches.open(SHELL).then((c) => c.put(req, copy)); }
      resolve(res);
    }, (err) => { clearTimeout(timer); reject(err); });
  });
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  if (CDN_HOSTS.includes(url.hostname)) { // versioned files: cache first
    e.respondWith(caches.open(CDN).then(async (c) => {
      const hit = await c.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok || res.type === 'opaque') await c.put(req, res.clone());
      return res;
    }));
    return;
  }

  if (url.origin === self.location.origin) { // app files: network first (3 s at most), then the saved copy
    e.respondWith(fromNetwork(req).catch(async (err) => {
      const hit = await caches.match(req, { ignoreSearch: true });
      if (hit) return hit;
      // Only a page load falls back to the app's page. A script or data file never gets HTML in its place.
      if (req.mode === 'navigate') { const page = await caches.match('index.html'); if (page) return page; }
      return fetch(req).catch(() => { throw err; });
    }));
  }
});
