// The weather and the sky over one place (CONFIG.WEATHER). No page access here: app.js draws it.
// Weather from Open-Meteo (https://open-meteo.com, free for non-commercial use, no key). Only the city's coordinates are sent.

// The kinds the app can draw, from the WMO weather codes the service uses.
const WMO = [
  [[0, 1], 'clear'], [[2], 'cloudy'], [[3], 'overcast'], [[45, 48], 'fog'],
  [[51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82], 'rain'], [[71, 73, 75, 77, 85, 86], 'snow'], [[95, 96, 97, 99], 'storm'],
];
const HEAVY = [65, 67, 75, 82, 86, 97, 99];
export const weatherKind = code => (WMO.find(([codes]) => codes.includes(code)) || [])[1] || 'cloudy';
export const weatherHeavy = code => HEAVY.includes(code);

const SAY = {
  clear: ['The sky is clear', 'The stars are out'], cloudy: ['A few clouds are out', 'A few clouds are out'],
  overcast: ['The sky is grey', 'No stars tonight'], fog: ['Fog hangs low', 'Fog hangs low'],
  rain: ['It is raining', 'It is raining'], snow: ['It is snowing', 'It is snowing'], storm: ['A storm is raging', 'A storm is raging'],
};
export function weatherLine(place, w, phase) {
  const heavy = weatherHeavy(w.code) && { rain: 'It is pouring', snow: 'It is snowing hard' }[weatherKind(w.code)];
  return `${heavy || SAY[weatherKind(w.code)][phase === 'night' ? 1 : 0]} in ${place}. ${w.temp}°`;
}

export async function fetchWeather({ lat, lon }, fetcher = fetch) {
  const response = await fetcher(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,weather_code`);
  if (!response.ok) throw new Error('No weather.');
  const now = (await response.json()).current;
  if (!Number.isFinite(now?.temperature_2m) || !Number.isFinite(now?.weather_code)) throw new Error('No weather.');
  return { temp: Math.round(now.temperature_2m) || 0, code: now.weather_code, at: Date.now() };
}

// How high the sun stands, in degrees. Good to about a degree, which is a few minutes of sunset. Works offline
// and in any time zone.
export function sunHeight(ts, lat, lon) {
  const rad = Math.PI / 180;
  const d = ts / 86400000 - 10957.5;                       // days since noon UTC on 1 Jan 2000
  const g = (357.529 + 0.98560028 * d) * rad;
  const l = (280.459 + 0.98564736 * d + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * rad;
  const tilt = 23.439 * rad;
  const ra = Math.atan2(Math.cos(tilt) * Math.sin(l), Math.cos(l));
  const dec = Math.asin(Math.sin(tilt) * Math.sin(l));
  const hour = ((18.697374558 + 24.06570982441908 * d) * 15 + lon) * rad - ra;
  return Math.asin(Math.sin(lat * rad) * Math.sin(dec) + Math.cos(lat * rad) * Math.cos(dec) * Math.cos(hour)) / rad;
}
// dusk is also dawn: from about half an hour before sunrise to half an hour after it, and the same around sunset.
export function skyPhase(ts, { lat, lon }) {
  const h = sunHeight(ts, lat, lon);
  return h > 4 ? 'day' : h > -6 ? 'dusk' : 'night';
}
