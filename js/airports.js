// Finds airports and measures routes. No page code here, so it can be tested alone.
const rad = (deg) => (deg * Math.PI) / 180;
const deg = (r) => (r * 180) / Math.PI;
const plain = (text) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();

/** Turns the rows of assets/airports.json into airports. */
export const readAirports = (rows) => rows.map(([code, city, name, country, lat, lon, big]) => ({ code, city, name, country, location: [lat, lon], big: Boolean(big), key: plain(`${city} ${name}`), cityKey: plain(city) }));
export const label = (airport) => `${airport.city} (${airport.code})`;

/** The airport a visitor typed: its label, its code or its city. Big airports come first in the list, so they win. */
export function findAirport(text, airports) {
  const typed = plain(text);
  if (!typed) return null;
  return airports.find((a) => plain(label(a)) === typed) ?? airports.find((a) => a.code.toLowerCase() === typed) ?? airports.find((a) => plain(a.city) === typed) ?? null;
}

/** Best matches first: code, then start of the city, then any word in the city or airport name. */
export function searchAirports(text, airports, limit = 6) {
  const typed = plain(text);
  if (!typed) return [];
  const rank = (a) => {
    if (a.code.toLowerCase() === typed) return 0;
    if (a.cityKey === typed) return 1;
    if (a.cityKey.startsWith(typed)) return 2;
    if (a.key.split(/[\s-]+/).some((word) => word.startsWith(typed))) return 3;
    return a.key.includes(typed) ? 4 : 9;
  };
  return airports.map((a) => [rank(a), a]).filter(([r]) => r < 9).sort((x, y) => x[0] - y[0] || y[1].big - x[1].big).slice(0, limit).map(([, a]) => a);
}

const point = ([lat, lon]) => [Math.cos(rad(lat)) * Math.cos(rad(lon)), Math.cos(rad(lat)) * Math.sin(rad(lon)), Math.sin(rad(lat))];

/** Angle between two places seen from the centre of the Earth, in radians. */
export function angleBetween(a, b) {
  const [p, q] = [point(a), point(b)];
  return Math.acos(Math.min(1, Math.max(-1, p[0] * q[0] + p[1] * q[1] + p[2] * q[2])));
}
export const distanceKm = (a, b) => Math.round((angleBetween(a, b) * 6371) / 10) * 10;

/** The point halfway along the shortest route. */
export function midpoint(a, b) {
  const [p, q] = [point(a), point(b)];
  const [x, y, z] = p.map((n, i) => n + q[i]);
  if (Math.hypot(x, y, z) < 1e-6) return a;
  return [deg(Math.atan2(z, Math.hypot(x, y))), deg(Math.atan2(y, x))];
}
