// weather.js: the weather where you are, from Open-Meteo (open-meteo.com: free, no account, no key).
// alarmMe sends it only a rough location (rounded to about 10 km) and gets back the forecast; your
// name, classes and alarms never leave the phone. Weather is off until you pick a place.
// Pure functions: tested in test/weather.test.mjs. app.js does the fetching and the drawing.

export const FORECAST = 'https://api.open-meteo.com/v1/forecast';
export const GEOCODE = 'https://geocoding-api.open-meteo.com/v1/search';
export const MAX_AGE = 30 * 60e3;      // fetch again after 30 min
export const TOO_OLD = 36 * 3600e3;    // older than this, a forecast isn't shown at all
const HOUR = 3600e3;

const num = (v) => (v === null || v === undefined || v === '' || typeof v === 'boolean' ? null : Number.isFinite(Number(v)) ? Number(v) : null);
const round1 = (v) => Math.round(v * 10) / 10;
const pad = (n) => String(n).padStart(2, '0');
// Text from outside is data: control characters out, spaces squeezed, length capped.
export const cleanText = (s, n) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);

// °F where people use it (the US), °C everywhere else.
export const defaultUnit = (lang) => (/-(US|LR)$/i.test(String(lang || '')) ? 'F' : 'C');
export const cleanUnit = (u, lang) => (u === 'F' || u === 'C' ? u : defaultUnit(lang));

// A place: a name to show, and where it is, rounded to 0.1° (about 10 km).
export function cleanPlace(p) {
  if (!p || typeof p !== 'object') return null;
  const lat = num(p.lat), lon = num(p.lon);
  if (lat === null || lon === null || Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
  return { name: cleanText(p.name, 40) || 'My area', lat: round1(lat), lon: round1(lon) };
}

export function forecastUrl(place, unit) {
  return `${FORECAST}?latitude=${place.lat}&longitude=${place.lon}`
    + '&current=temperature_2m,apparent_temperature,weather_code,is_day'
    + '&hourly=temperature_2m,weather_code,precipitation_probability'
    + '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunrise,sunset'
    + `&temperature_unit=${unit === 'F' ? 'fahrenheit' : 'celsius'}&timezone=auto&timeformat=unixtime&forecast_days=3`;
}
export const cleanQuery = (q) => cleanText(q, 60);
export const geocodeUrl = (q) => `${GEOCODE}?name=${encodeURIComponent(cleanQuery(q))}&count=6&language=en&format=json`;

// Town search results: [{ name, lat, lon, label: 'Springfield, Illinois, United States' }]
export function parseGeocode(j) {
  const list = Array.isArray(j?.results) ? j.results : [];
  return list.map((r) => {
    const p = cleanPlace({ name: r?.name, lat: r?.latitude, lon: r?.longitude });
    if (!p) return null;
    const where = [r.admin1, r.country].map((s) => cleanText(s, 40)).filter((s) => s && s !== p.name);
    return { ...p, label: [p.name, ...where].join(', ') };
  }).filter(Boolean).slice(0, 6);
}

// Open-Meteo's answer -> { unit, at, now, hours, days }, every number checked; null if unusable.
// Times come as Unix seconds; a day's date is its local midnight plus the place's UTC offset.
export function parseForecast(j, unit, fetchedAt = Date.now()) {
  if (!j || typeof j !== 'object') return null;
  const off = num(j.utc_offset_seconds) ?? 0;
  const ms = (v) => (num(v) === null ? null : num(v) * 1000);
  const hours = [];
  const h = j.hourly || {};
  if (Array.isArray(h.time)) {
    h.time.slice(0, 96).forEach((t, i) => {
      const at = ms(t), temp = num(h.temperature_2m?.[i]);
      if (at !== null && temp !== null) hours.push({ t: at, temp, code: num(h.weather_code?.[i]), pop: num(h.precipitation_probability?.[i]) });
    });
  }
  const days = [];
  const d = j.daily || {};
  if (Array.isArray(d.time)) {
    d.time.slice(0, 7).forEach((t, i) => {
      if (num(t) === null) return;
      const local = new Date((num(t) + off) * 1000);
      days.push({ key: `${local.getUTCFullYear()}-${pad(local.getUTCMonth() + 1)}-${pad(local.getUTCDate())}`,
        hi: num(d.temperature_2m_max?.[i]), lo: num(d.temperature_2m_min?.[i]), code: num(d.weather_code?.[i]),
        pop: num(d.precipitation_probability_max?.[i]), rise: ms(d.sunrise?.[i]), set: ms(d.sunset?.[i]) });
    });
  }
  const c = j.current || {};
  let now = num(c.temperature_2m) === null ? null
    : { t: ms(c.time) ?? fetchedAt, temp: num(c.temperature_2m), feels: num(c.apparent_temperature), code: num(c.weather_code), day: num(c.is_day) !== 0 };
  if (!now) { const near = nearest(hours, fetchedAt); if (near) now = { ...near, feels: null, day: true }; }
  if (!now) return null;
  return { unit: unit === 'F' ? 'F' : 'C', at: fetchedAt, now, hours, days };
}

// What a weather code means (WMO codes, as Open-Meteo uses them), and which icon draws it.
const CODES = [
  [[0], 'Clear', 'clear'], [[1], 'Mostly clear', 'clear'], [[2], 'Partly cloudy', 'partly'], [[3], 'Cloudy', 'cloud'],
  [[45, 48], 'Fog', 'fog'], [[51, 53, 55], 'Drizzle', 'rain'], [[56, 57], 'Freezing drizzle', 'ice'],
  [[61], 'Light rain', 'rain'], [[63], 'Rain', 'rain'], [[65], 'Heavy rain', 'rain'], [[66, 67], 'Freezing rain', 'ice'],
  [[71], 'Light snow', 'snow'], [[73], 'Snow', 'snow'], [[75], 'Heavy snow', 'snow'], [[77], 'Snow grains', 'snow'],
  [[80], 'Showers', 'rain'], [[81], 'Showers', 'rain'], [[82], 'Heavy showers', 'rain'], [[85, 86], 'Snow showers', 'snow'],
  [[95], 'Thunderstorms', 'storm'], [[96, 99], 'Thunderstorms and hail', 'storm'],
];
export const KNOWN_CODES = CODES.flatMap(([cs]) => cs);
export function describe(code, day = true) {
  const hit = CODES.find(([cs]) => cs.includes(code));
  const kind = hit ? hit[2] : 'cloud';
  const icon = kind === 'ice' ? 'snow' : !day && (kind === 'clear' || kind === 'partly') ? `${kind}-night` : kind;
  return { text: hit ? hit[1] : '', kind, icon };
}

// Line icons on a 24 x 24 grid, drawn with a stroke (no fill).
const CLOUD_UP = 'M7 14.5h10a3.5 3.5 0 0 0 0-7 4.6 4.6 0 0 0-8.8-1.2A4 4 0 0 0 7 14.5z';
const CLOUD_BACK = 'M9.5 19.5h8a3.5 3.5 0 0 0 0-7 4.6 4.6 0 0 0-8.8-1.2A4 4 0 0 0 9.5 19.5z';
export const ICONS = {
  clear: 'M12 7.5a4.5 4.5 0 1 1 0 9 4.5 4.5 0 1 1 0-9zM12 2v2.2M12 19.8V22M2 12h2.2M19.8 12H22M4.9 4.9l1.6 1.6M17.5 17.5l1.6 1.6M4.9 19.1l1.6-1.6M17.5 6.5l1.6-1.6',
  'clear-night': 'M19.8 14.8A8.3 8.3 0 0 1 9.2 4.2a8.3 8.3 0 1 0 10.6 10.6z',
  partly: `M8 2.5v1.6M3 4.6l1.1 1.1M1.8 9.6h1.6M12.9 4.6l-1.1 1.1M4.7 12.6a3.8 3.8 0 0 1 6.8-4.2${CLOUD_BACK}`,
  'partly-night': `M11.3 3.6a4.6 4.6 0 0 0-6.6 6.3 4.6 4.6 0 0 0 1.4 1.4${CLOUD_BACK}`,
  cloud: 'M6.5 18.5h11a4 4 0 0 0 0-8 5.3 5.3 0 0 0-10.1-1.4A4.7 4.7 0 0 0 6.5 18.5z',
  fog: 'M4 7.5h16M2.5 11.5h19M4 15.5h16M7 19.5h10',
  rain: `${CLOUD_UP}M8.6 17.4l-1.1 2.8M12.6 17.4l-1.1 2.8M16.6 17.4l-1.1 2.8`,
  snow: `${CLOUD_UP}M8.5 18.2v.01M12.5 18.2v.01M16.5 18.2v.01M10.5 21.2v.01M14.5 21.2v.01`,
  storm: `${CLOUD_UP}M12.8 15.4l-2.4 3.4h3.2l-2.4 3.6`,
};

// The hourly entry nearest a moment (within 90 minutes), or null.
function nearest(hours, ms) {
  let best = null;
  for (const h of hours) if (Math.abs(h.t - ms) <= 1.5 * HOUR && (!best || Math.abs(h.t - ms) < Math.abs(best.t - ms))) best = h;
  return best;
}
export const hourAt = (fc, ms) => (fc ? nearest(fc.hours, ms) : null);
// The weather at a moment: the measured "current" reading if it's from within 90 minutes, else the forecast hour.
export const weatherAt = (fc, ms) => (!fc ? null : Math.abs(fc.now.t - ms) <= 1.5 * HOUR ? fc.now : hourAt(fc, ms));
export const dayOf = (fc, key) => (fc ? fc.days.find((d) => d.key === key) || null : null);
// Is it light out at that moment? (sunrise to sunset of that date, if known)
export function isDayAt(fc, ms, key) {
  const d = dayOf(fc, key);
  return d && d.rise && d.set ? ms >= d.rise && ms < d.set : true;
}

// One line of advice for getting out the door. Temperatures are judged in °F.
const WET = ['rain', 'ice', 'snow', 'storm'];
export function advice({ temp, pop, kinds }, unit) {
  const f = unit === 'C' ? (temp * 9) / 5 + 32 : temp;
  if (kinds.includes('storm')) return 'Storms around: take an umbrella.';
  if (kinds.includes('snow') || kinds.includes('ice')) return 'Snow or ice: leave a few minutes early.';
  if (kinds.includes('rain') || pop >= 50) return 'Take an umbrella.';
  if (f <= 35) return 'Freezing: wear a warm coat.';
  if (f <= 52) return 'Chilly: bring a jacket.';
  if (f >= 88) return 'Hot: bring water.';
  return '';
}

// The weather when an alarm rings, and over the next few hours (the walk to class).
export function outlook(fc, ms, key, span = 3) {
  const at = hourAt(fc, ms);
  if (!at) return null;
  const win = fc.hours.filter((h) => h.t >= at.t && h.t <= at.t + span * HOUR);
  const pop = Math.max(0, ...win.map((h) => h.pop ?? 0));
  const kinds = [...new Set(win.map((h) => describe(h.code).kind).filter((k) => WET.includes(k)))];
  const d = describe(at.code, isDayAt(fc, at.t, key));
  return { t: at.t, temp: at.temp, code: at.code, text: d.text, icon: d.icon, pop, advice: advice({ temp: at.temp, pop, kinds }, fc.unit) };
}

export const deg = (v) => (v === null || v === undefined ? '--°' : `${Math.round(v)}°`);

// What the phone says after you're up: "It's 41 degrees and light rain, with a high of 55. Take an umbrella."
export function spoken(fc, ms, key) {
  if (!fc) return '';
  const h = weatherAt(fc, ms);
  if (!h) return '';
  const what = describe(h.code).text.toLowerCase();
  const day = dayOf(fc, key);
  const hi = day && day.hi !== null ? `, with a high of ${Math.round(day.hi)}` : '';
  const o = outlook(fc, ms, key);
  return `It's ${Math.round(h.temp)} degrees${what ? ` and ${what}` : ''}${hi}.${o && o.advice ? ` ${o.advice}` : ''}`;
}
