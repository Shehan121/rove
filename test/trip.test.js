import test from 'node:test';
import assert from 'node:assert/strict';
import { trip, planRepairs, formatTime, isNextDay } from '../js/trip.js';

const summary = (delay) => planRepairs(trip, delay).fixes.map((f) => `${f.id} ${formatTime(f.time)}${isNextDay(f.time) ? '+1' : ''} ${f.cost}`);

test('no delay needs no repair', () => assert.deepEqual(summary(0), []));
test('one hour keeps dinner tonight', () => assert.deepEqual(summary(60), ['transfer 19:40 0', 'hotel 20:15 0', 'dinner 20:45 0']));
test('three hours moves dinner to tomorrow and adds the night rate', () => {
  assert.deepEqual(summary(180), ['transfer 21:40 12', 'hotel 22:15 0', 'dinner 20:30+1 0']);
  assert.equal(planRepairs(trip, 180).cost, 12);
});
test('six hours crosses midnight', () => assert.deepEqual(summary(360), ['transfer 00:40+1 12', 'hotel 01:15+1 0', 'dinner 20:30+1 0']));
test('a delay only breaks what it reaches', () => assert.deepEqual(summary(20), ['transfer 19:00 0', 'hotel 19:35 0']));
test('planning leaves the trip untouched', () => {
  const before = JSON.stringify(trip);
  planRepairs(trip, 360);
  assert.equal(JSON.stringify(trip), before);
});
