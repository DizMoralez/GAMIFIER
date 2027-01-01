// The time of day behind the home screen (CONFIG.SKY). No page access, no network: app.js draws it.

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
