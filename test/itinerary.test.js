import test from 'node:test';
import assert from 'node:assert/strict';
import { trip, planRepairs, findChanges } from '../js/trip.js';
import { chooseSites, offers } from '../js/trust.js';
import { buildItinerary } from '../js/itinerary.js';

const request = { from: 'New York', to: 'Lisbon', day: '2027-01-07', budget: 600 };
const choices = chooseSites(offers);
const build = (plan) => buildItinerary({ request, trip, choices, plan });

test('the same prices need no second look', () => assert.deepEqual(findChanges(planRepairs(trip, 180), planRepairs(trip, 180)), []));
test('a raised price is caught', () => {
  const [change, ...rest] = findChanges(planRepairs(trip, 180), planRepairs(trip, 180, { nightRate: 15 }));
  assert.equal(rest.length, 0);
  assert.deepEqual([change.id, change.was.cost, change.now.cost], ['transfer', 12, 15]);
});
test('a night price does not affect a daytime plan', () => assert.deepEqual(findChanges(planRepairs(trip, 60), planRepairs(trip, 60, { nightRate: 15 })), []));

test('an unchanged trip lists prices and trust results', () => {
  const it = build();
  assert.deepEqual([it.booked, it.extra, it.total], [534, 0, 534]);
  assert.ok(it.rows.every((r) => r.was === null));
  assert.equal(it.rows.find((r) => r.id === 'hotel').name, 'Casa Alba');
  assert.match(it.rows.find((r) => r.id === 'transfer').trust, /^Caution, 3 of 4/);
});
test('an approved repair shows old and new times, the next day and the extra cost', () => {
  const it = build(planRepairs(trip, 360));
  const hotel = it.rows.find((r) => r.id === 'hotel');
  assert.deepEqual([hotel.time, hotel.day, hotel.was.time, hotel.was.day], ['01:15', 'Fri 8 January', '19:15', 'Thu 7 January']);
  assert.deepEqual([it.extra, it.total], [12, 546]);
  assert.equal(it.rows[0].was.time, '18:05');
});
