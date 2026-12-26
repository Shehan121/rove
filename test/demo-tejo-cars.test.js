import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { inspect } from '../js/trust.js';
import { trip, planRepairs, formatTime } from '../js/trip.js';
import { readPage } from '../backend/pages.js';

const page = readFileSync(new URL('../demo-sites/tejo-cars/index.html', import.meta.url), 'utf8');
const offer = readPage(page);

test('unclear refund terms get a caution, and nothing else is wrong', () => {
  const { verdict, checks } = inspect({ id: 'transfer', ...offer });
  assert.equal(verdict, 'caution');
  assert.deepEqual(checks.filter((c) => !c.passed).map((c) => c.id), ['refund']);
});
test('the pickup time and the night rate match Rove’s plans', () => {
  assert.ok(page.includes(`<dd>${formatTime(trip.stops[1].time)}, arrivals hall</dd>`));
  const extra = planRepairs(trip, 180).fixes.find((f) => f.id === 'transfer').cost;
  assert.ok(page.includes(`id="night" value="${offer.quote + extra}">€${offer.quote + extra}<`));
});
