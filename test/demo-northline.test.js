import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createWatch, describe, isFlight } from '../demo-sites/northline/arrival.js';
import { trip, planRepairs, formatTime } from '../js/trip.js';

const flight = (delay) => ({ scheduled: 1085, landing: 1085 + delay, delay });

test('the planned time matches the trip, in the script and in the page', () => {
  const planned = formatTime(trip.stops[0].time);
  assert.equal(describe(null).landing, planned);
  assert.ok(readFileSync(new URL('../demo-sites/northline/index.html', import.meta.url), 'utf8').includes(`<strong id="landing">${planned}</strong>`));
});
test('every demo delay is shown as Rove shows it', () => {
  for (const delay of [60, 180, 360]) assert.equal(describe(flight(delay)).landing, formatTime(planRepairs(trip, delay).landing));
  assert.deepEqual(describe(flight(0)), { planned: '', landing: '18:05', nextDay: '', status: 'On time.' });
  assert.deepEqual(describe(flight(180)), { planned: '18:05', landing: '21:05', nextDay: '', status: 'Delayed by 3 hours.' });
});
test('six hours late lands after midnight, the next day', () => assert.deepEqual(describe(flight(360)), { planned: '18:05', landing: '00:05', nextDay: 'the next day', status: 'Delayed by 6 hours.' }));
test('a late reply never replaces a newer one', async () => {
  const waiting = [], seen = [];
  const check = createWatch({ get: () => new Promise((done) => waiting.push(done)), show: (f) => seen.push(f.delay) });
  const both = [check(), check()];
  waiting[1](flight(180));
  waiting[0](flight(0));
  await Promise.all(both);
  assert.deepEqual(seen, [180]);
});
test('a failed or broken reply changes nothing', async () => {
  for (const reply of [null, {}, { ...flight(60), landing: '19:05' }]) {
    assert.ok(!isFlight(reply));
    await createWatch({ get: async () => reply, show: () => assert.fail('shown') })();
  }
});
