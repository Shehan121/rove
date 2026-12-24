import test from 'node:test';
import assert from 'node:assert/strict';
import { answer, formatTime, isFree, slots } from '../demo-sites/mesa-nove/tables.js';
import { trip, planRepairs } from '../js/trip.js';

test('tables run from 19:00 to the last seating at 22:00', () => assert.deepEqual([slots[0], slots.at(-1)].map(formatTime), ['19:00', '22:00']));
test('it answers for tonight and tomorrow', () => {
  assert.equal(answer('tonight', 1230), 'Yes, there is a table at 20:30 tonight.');
  assert.equal(answer('tomorrow', 1200), 'No, we’re full at 20:00 tomorrow. The next free table is at 20:15.');
  assert.equal(answer('tonight', 1335), 'No, the last seating is at 22:00.');
  assert.ok(!isFree('sunday', 1230) && !isFree('tonight', 1231));
});
test('every table Rove books or moves to is free', () => {
  assert.ok(isFree('tonight', trip.stops[3].time));
  for (const delay of [60, 180, 360]) {
    const { time } = planRepairs(trip, delay).fixes.find((f) => f.id === 'dinner');
    assert.ok(time < 1440 ? isFree('tonight', time) : isFree('tomorrow', time - 1440), `${delay} minutes late`);
  }
});
