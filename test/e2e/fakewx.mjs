// A stand-in for Open-Meteo in the browser tests: the tests catch every request to open-meteo.com
// (Chrome DevTools "Fetch" domain) and answer with these, so nothing goes out to the internet.
// Edge is also started with open-meteo.com resolving nowhere, in case a request slipped past.
export const NO_WEATHER_NET = '--host-resolver-rules=MAP *.open-meteo.com ~NOTFOUND, MAP open-meteo.com ~NOTFOUND';

// Three days from the current hour, in the computer's time zone: partly cloudy and mild, with rain
// from 7 to 10 tomorrow morning (so a morning alarm gets "Take an umbrella").
export function fakeForecast(now = Date.now()) {
  const off = -new Date(now).getTimezoneOffset() * 60;
  const start = new Date(now); start.setMinutes(0, 0, 0);
  const hourly = { time: [], temperature_2m: [], weather_code: [], precipitation_probability: [] };
  for (let i = 0; i < 72; i++) {
    const d = new Date(start.getTime() + i * 3600e3), h = d.getHours(), tomorrow = d.getDate() !== new Date(now).getDate();
    const wet = tomorrow && h >= 7 && h <= 10 && d.getTime() - now < 36 * 3600e3;
    hourly.time.push(d.getTime() / 1000);
    hourly.temperature_2m.push(Math.round((47 + 8 * Math.sin(((h - 9) / 24) * 2 * Math.PI)) * 10) / 10);
    hourly.weather_code.push(wet ? 61 : 2);
    hourly.precipitation_probability.push(wet ? 70 : 10);
  }
  const daily = { time: [], weather_code: [], temperature_2m_max: [], temperature_2m_min: [], precipitation_probability_max: [], sunrise: [], sunset: [] };
  for (let i = 0; i < 3; i++) {
    const m = new Date(now); m.setHours(0, 0, 0, 0); m.setDate(m.getDate() + i);
    daily.time.push(m.getTime() / 1000);
    daily.weather_code.push(i === 1 ? 61 : 2);
    daily.temperature_2m_max.push(55 + i); daily.temperature_2m_min.push(39 + i);
    daily.precipitation_probability_max.push(i === 1 ? 70 : 10);
    daily.sunrise.push(m.getTime() / 1000 + 7 * 3600); daily.sunset.push(m.getTime() / 1000 + 17 * 3600);
  }
  const h = new Date(now).getHours();
  return { latitude: 39.8, longitude: -89.6, utc_offset_seconds: off, timezone: 'Local',
    current: { time: Math.floor(now / 1000), temperature_2m: 48.2, apparent_temperature: 44, weather_code: 2, is_day: h >= 7 && h < 17 ? 1 : 0 },
    hourly, daily };
}
export const fakeTowns = {
  results: [
    { name: 'Springfield', latitude: 39.80172, longitude: -89.64371, admin1: 'Illinois', country: 'United States' },
    { name: 'Springfield', latitude: 37.21533, longitude: -93.29824, admin1: 'Missouri', country: 'United States' },
  ],
};

// Answers open-meteo.com requests on a DevTools page connection: send(method, params), on(listener).
// Returns the list of URLs asked for (so a test can check what went out).
export async function fakeWeather(page) {
  const asked = [];
  page.on(async (m) => {
    if (m.method !== 'Fetch.requestPaused') return;
    const url = m.params.request.url;
    asked.push(url);
    const body = url.includes('geocoding') ? (/name=Nowhereville/.test(url) ? {} : fakeTowns) : fakeForecast();
    await page.send('Fetch.fulfillRequest', {
      requestId: m.params.requestId, responseCode: 200,
      responseHeaders: [{ name: 'Content-Type', value: 'application/json' }, { name: 'Access-Control-Allow-Origin', value: '*' }],
      body: Buffer.from(JSON.stringify(body)).toString('base64'),
    }).catch(() => {});
  });
  await page.send('Fetch.enable', { patterns: [{ urlPattern: '*open-meteo.com*' }] });
  return asked;
}
