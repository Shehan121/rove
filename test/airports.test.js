import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readAirports, findAirport, searchAirports, distanceKm, midpoint, label } from '../js/airports.js';

const airports = readAirports(JSON.parse(readFileSync(new URL('../assets/airports.json', import.meta.url))));
const get = (code) => airports.find((a) => a.code === code);
const codes = (text) => searchAirports(text, airports).map((a) => a.code);

test('the list is complete and valid', () => {
  assert.ok(airports.length > 4000);
  assert.equal(new Set(airports.map((a) => a.code)).size, airports.length);
  assert.ok(airports.every((a) => a.city && a.name && /^[A-Z]{2}$/.test(a.country) && Math.abs(a.location[0]) <= 90 && Math.abs(a.location[1]) <= 180));
});
test('an airport is found by label, code or city', () => {
  for (const text of ['New York (JFK)', 'jfk', ' new york ']) assert.equal(findAirport(text, airports)?.code, 'JFK', text);
  assert.equal(findAirport('', airports), null);
  assert.equal(findAirport('Atlantis', airports), null);
  assert.ok(airports.every((a) => findAirport(label(a), airports).cityKey === a.cityKey));
});
test('search puts codes first and ignores accents', () => {
  assert.equal(codes('lis')[0], 'LIS');
  assert.ok(codes('zürich').includes('ZRH'));
  assert.ok(codes('heathrow').includes('LHR'));
  assert.deepEqual(codes('qqqq'), []);
  assert.ok(codes('san').length <= 6);
});
test('distances and midpoints follow the globe', () => {
  assert.ok(Math.abs(distanceKm(get('JFK').location, get('LIS').location) - 5420) < 40);
  const [, lon] = midpoint([0, 170], [0, -170]);
  assert.ok(Math.abs(Math.abs(lon) - 180) < 1e-6, 'crosses the date line the short way');
});
