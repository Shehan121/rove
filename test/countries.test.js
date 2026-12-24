import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readCountries, countryAt, countryName } from '../js/countries.js';
import { toPlace, toScreen } from '../js/sphere.js';

const read = (file) => readFileSync(new URL(`../assets/${file}`, import.meta.url), 'utf8');
const grid = readCountries(read('countries.txt'));
const best = JSON.parse(read('best-for.json'));

test('every country on the map and every airport country has a caption, a name and a picture', () => {
  const codes = new Set([...grid.filter(Boolean), ...JSON.parse(read('airports.json')).map((a) => a[3])]);
  assert.ok(codes.size > 240);
  for (const code of codes) {
    const [picture, text] = best.countries[code] ?? [];
    assert.ok(text && text.length <= 40, `${code}: ${text}`);
    assert.match(best.pictures[picture] ?? '', new RegExp(`^[0-7]{${best.size ** 2}}$`), code);
    assert.ok([...best.pictures[picture]].filter((d) => d > 0).length > 60, `${code} is nearly empty`);
    assert.notEqual(countryName(code), code);
  }
});
test('places are in the right country', () => {
  const places = { FR: [47, 2.5], GF: [4, -53], RE: [-21.1, 55.5], UA: [50.4, 30.5], PS: [31.95, 35.2], LS: [-29.5, 28.2], US: [64, -150], RU: [66, -175], NZ: [-44, 170], AQ: [-85, 0], SG: [1.35, 103.8], VA: [41.9, 12.45], LI: [47.15, 9.55], SM: [43.94, 12.46], AD: [42.55, 1.55], MV: [4.2, 73.5] };
  for (const [code, place] of Object.entries(places)) assert.equal(countryAt(place, grid, 0.3), code, code);
  assert.equal(countryAt([45, 34.2], grid), 'UA', 'Crimea');
});
test('the open sea has no country, but a near miss finds the coast', () => {
  assert.equal(countryAt([35, -40], grid, 2), null);
  assert.equal(countryAt([38.7, -9.9], grid), null);
  assert.equal(countryAt([38.7, -9.9], grid, 1), 'PT');
  assert.equal(countryAt([-17, 179.99], grid, 1), 'FJ', 'reaches across the date line');
});
test('screen points and places convert both ways', () => {
  for (const phi of [0, 2.4, -5]) for (const theta of [-1.2, 0, 0.7]) for (const reach of [0.8, 3]) for (const place of [[38.7, -9.1], [-33, 151], [70, -150], [0, 179]]) {
    const point = toScreen(place, { phi, theta }, reach);
    if (!point.front) continue;
    const back = toPlace(point, { phi, theta }, reach);
    assert.ok(Math.abs(back[0] - place[0]) < 1e-6 && Math.abs(back[1] - place[1]) < 1e-6, `${place} became ${back}`);
  }
  assert.equal(toPlace({ x: 0.01, y: 0.01 }, { phi: 0, theta: 0 }, 0.8), null);
});
