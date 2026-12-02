// Run: node test/weather.test.mjs
// Weather: places, the Open-Meteo addresses, reading its answer (every value checked), what the
// codes mean, the forecast at alarm time, advice, and what the phone says in the morning.
import { cleanPlace, defaultUnit, cleanUnit, forecastUrl, geocodeUrl, parseGeocode, parseForecast, describe, ICONS, KNOWN_CODES,
  hourAt, weatherAt, dayOf, isDayAt, advice, outlook, deg, spoken, FORECAST, GEOCODE } from '../weather.js';
import { suite } from './lib/t.mjs';

const { check, ok, done } = suite('weather');

// ---- places
check('rounds to about 10 km', cleanPlace({ name: 'Springfield', lat: 39.80172, lon: -89.64371 }), { name: 'Springfield', lat: 39.8, lon: -89.6 });
check('no name: My area', cleanPlace({ lat: 1, lon: 2 }).name, 'My area');
check('names are cleaned and capped', cleanPlace({ name: 'A\u0000B   ' + 'x'.repeat(60), lat: 1, lon: 2 }).name.length, 40);
check('off the map: no place', [cleanPlace({ lat: 91, lon: 0 }), cleanPlace({ lat: 0, lon: 181 }), cleanPlace({ lat: '', lon: 3 }), cleanPlace(null), cleanPlace({ lat: true, lon: 1 })], [null, null, null, null, null]);
check('°F in the US, °C elsewhere', [defaultUnit('en-US'), defaultUnit('en-GB'), defaultUnit('fr-FR'), defaultUnit('')], ['F', 'C', 'C', 'C']);
check('a chosen unit wins', [cleanUnit('C', 'en-US'), cleanUnit('x', 'en-US')], ['C', 'F']);

// ---- addresses: only the rough place and what to show go out
const url = forecastUrl({ lat: 39.8, lon: -89.6 }, 'F');
ok('forecast from Open-Meteo', url.startsWith(`${FORECAST}?latitude=39.8&longitude=-89.6&`), url);
ok('in °F, local times, 3 days', /temperature_unit=fahrenheit/.test(url) && /timezone=auto/.test(url) && /timeformat=unixtime/.test(url) && /forecast_days=3/.test(url));
ok('°C when asked', /temperature_unit=celsius/.test(forecastUrl({ lat: 1, lon: 2 }, 'C')));
check('town search is encoded and capped', geocodeUrl('São Paulo & co' + 'x'.repeat(80)).startsWith(`${GEOCODE}?name=S%C3%A3o%20Paulo%20%26%20co`), true);

// ---- town search
const towns = parseGeocode({ results: [
  { name: 'Springfield', latitude: 39.80172, longitude: -89.64371, admin1: 'Illinois', country: 'United States' },
  { name: 'Springfield', latitude: 37.21533, longitude: -93.29824, admin1: 'Missouri', country: 'United States' },
  { name: 'Broken', latitude: 'x', longitude: 1 },
  { name: 'Singapore', latitude: 1.29, longitude: 103.85, admin1: 'Singapore', country: 'Singapore' }] });
check('three usable towns', towns.length, 3);
check('labelled with state and country', towns[0].label, 'Springfield, Illinois, United States');
check('no repeated names in a label', towns[2].label, 'Singapore');
check('nothing found', parseGeocode({}), []);

// ---- reading a forecast (Open-Meteo's shape, Unix times)
const T0 = Date.UTC(2026, 11, 2, 12, 0) / 1000; // 6:00 AM in Chicago (UTC-6)
const hourly = { time: [], temperature_2m: [], weather_code: [], precipitation_probability: [] };
for (let i = 0; i < 48; i++) {
  hourly.time.push(T0 + i * 3600);
  hourly.temperature_2m.push(38 + i % 12);
  hourly.weather_code.push(i >= 2 && i <= 3 ? 61 : 3);
  hourly.precipitation_probability.push(i >= 2 && i <= 3 ? 70 : 10);
}
const RAW = {
  utc_offset_seconds: -21600,
  current: { time: T0, temperature_2m: 39.4, apparent_temperature: 33, weather_code: 3, is_day: 0 },
  hourly,
  daily: { time: [Date.UTC(2026, 11, 2, 6) / 1000, Date.UTC(2026, 11, 3, 6) / 1000], weather_code: [61, 0],
    temperature_2m_max: [55.2, 60], temperature_2m_min: [38.1, 41], precipitation_probability_max: [70, 5],
    sunrise: [T0 + 3600, T0 + 3600 + 86400], sunset: [T0 + 11 * 3600, T0 + 11 * 3600 + 86400] },
};
const fc = parseForecast(RAW, 'F', T0 * 1000);
check('current weather', [fc.now.temp, fc.now.code, fc.now.day], [39.4, 3, false]);
check('48 hours', fc.hours.length, 48);
check('days get their local date', fc.days.map((d) => d.key), ['2026-12-02', '2026-12-03']);
check('high and low', [dayOf(fc, '2026-12-02').hi, dayOf(fc, '2026-12-02').lo], [55.2, 38.1]);
check('unit kept', fc.unit, 'F');
check('junk: no forecast', [parseForecast(null, 'F'), parseForecast({}, 'F'), parseForecast({ current: { temperature_2m: 'hot' } }, 'F')], [null, null, null]);
const noCurrent = parseForecast({ ...RAW, current: undefined }, 'C', (T0 + 600) * 1000);
check('no current block: the nearest hour stands in', noCurrent.now.temp, 38);
const bad = parseForecast({ ...RAW, hourly: { ...hourly, temperature_2m: hourly.temperature_2m.map((v, i) => (i === 5 ? null : i === 6 ? 'x' : v)) } }, 'F', T0 * 1000);
check('bad hourly values are dropped', bad.hours.length, 46);
check('at most 4 days of hours', parseForecast({ ...RAW, hourly: { time: Array.from({ length: 200 }, (_, i) => T0 + i * 3600), temperature_2m: Array(200).fill(1) } }, 'F').hours.length, 96);

// ---- codes and icons
check('codes', [describe(0).text, describe(2).text, describe(61).text, describe(75).text, describe(95).text, describe(45).text], ['Clear', 'Partly cloudy', 'Light rain', 'Heavy snow', 'Thunderstorms', 'Fog']);
check('night icons', [describe(0, false).icon, describe(2, false).icon, describe(3, false).icon], ['clear-night', 'partly-night', 'cloud']);
check('freezing rain draws as snow/ice', describe(66).icon, 'snow');
check('unknown code: no words, a cloud', [describe(1234).text, describe(1234).icon], ['', 'cloud']);
ok('every code has an icon', KNOWN_CODES.every((c) => typeof ICONS[describe(c, true).icon] === 'string' && typeof ICONS[describe(c, false).icon] === 'string'));
ok('icons are plain path data', Object.values(ICONS).every((p) => /^[MmLlHhVvAaCcZz0-9.,\s-]+$/.test(p)));

// ---- alarm time
check('nearest hour', hourAt(fc, (T0 + 3600 + 1200) * 1000).t, (T0 + 3600) * 1000);
check('outside the forecast: nothing', hourAt(fc, (T0 + 60 * 3600) * 1000), null);
check('now: the measured reading wins over the forecast hour', weatherAt(fc, (T0 + 1800) * 1000).temp, 39.4);
check('later: the forecast hour', weatherAt(fc, (T0 + 4 * 3600) * 1000).temp, 42);
check('no forecast: nothing', weatherAt(null, 0), null);
check('dark before sunrise, light after', [isDayAt(fc, T0 * 1000, '2026-12-02'), isDayAt(fc, (T0 + 2 * 3600) * 1000, '2026-12-02')], [false, true]);
const o = outlook(fc, T0 * 1000, '2026-12-02');
check('at 6:00: 38°, cloudy', [o.temp, o.text], [38, 'Cloudy']);
check('rain in the next 3 hours: 70%, umbrella', [o.pop, o.advice], [70, 'Take an umbrella.']);
check('later, dry: just chilly', outlook(fc, (T0 + 8 * 3600) * 1000, '2026-12-02').advice, 'Chilly: bring a jacket.');

// ---- advice (judged in °F)
check('advice', [
  advice({ temp: 30, pop: 0, kinds: [] }, 'F'), advice({ temp: 48, pop: 0, kinds: [] }, 'F'), advice({ temp: 70, pop: 10, kinds: [] }, 'F'),
  advice({ temp: 95, pop: 0, kinds: [] }, 'F'), advice({ temp: 9, pop: 0, kinds: [] }, 'C'), advice({ temp: 70, pop: 60, kinds: [] }, 'F'),
  advice({ temp: 30, pop: 90, kinds: ['snow'] }, 'F'), advice({ temp: 70, pop: 90, kinds: ['rain', 'storm'] }, 'F'),
], ['Freezing: wear a warm coat.', 'Chilly: bring a jacket.', '', 'Hot: bring water.', 'Chilly: bring a jacket.', 'Take an umbrella.',
  'Snow or ice: leave a few minutes early.', 'Storms around: take an umbrella.']);
check('degrees', [deg(41.6), deg(-0.4), deg(null)], ['42°', '0°', '--°']);

// ---- what the phone says
check('the morning line', spoken(fc, (T0 + 2 * 3600) * 1000, '2026-12-02'), "It's 40 degrees and light rain, with a high of 55. Take an umbrella.");
check('no forecast for then: says nothing', spoken(fc, (T0 + 80 * 3600) * 1000, '2026-12-05'), '');
check('no forecast at all: says nothing', spoken(null, 0, ''), '');

done();
