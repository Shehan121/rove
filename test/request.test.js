import test from 'node:test';
import assert from 'node:assert/strict';
import { trip } from '../js/trip.js';
import { readRequest, today, addDays, formatDay } from '../js/request.js';

const now = '2026-12-24';
const good = { from: 'New York', to: 'Lisbon', day: '2027-01-07', budget: '600' };
const read = (change) => readRequest({ ...good, ...change }, { trip, now });

test('a complete form becomes a request', () => assert.deepEqual(read({}), { errors: {}, request: { from: 'New York', to: 'Lisbon', day: '2027-01-07', budget: 600 } }));
test('capitals and spaces in city names are forgiven', () => assert.deepEqual(read({ from: ' new york ' }).errors, {}));
test('airport codes and labels are accepted', () => assert.deepEqual(read({ from: 'jfk', to: 'Lisbon (LIS)' }).errors, {}));
test('other routes are refused, naming the demo route', () => {
  assert.match(read({ from: 'Paris' }).errors.from, /New York/);
  assert.match(read({ to: 'Rome' }).errors.to, /Lisbon/);
  assert.match(read({ from: 'New York (LGA)' }).errors.from, /JFK/);
});
test('missing and impossible dates are refused', () => {
  for (const day of ['', '2027-02-30', '2027-13-01', 'soon']) assert.match(read({ day }).errors.day, /arrive/, day);
});
test('today, past and far-off dates are refused', () => {
  for (const day of ['2026-12-24', '2026-12-01', '2028-01-01']) assert.ok(read({ day }).errors.day, day);
});
test('the budget must be a positive number', () => {
  for (const budget of ['', '0', '-5', 'lots']) assert.ok(read({ budget }).errors.budget, budget);
});
test('an empty form reports every field', () => assert.deepEqual(Object.keys(readRequest({ from: '', to: '', day: '', budget: '' }, { trip, now }).errors), ['from', 'to', 'day', 'budget']));
test('days follow the calendar', () => {
  assert.equal(today(new Date(2026, 11, 24, 23, 59)), '2026-12-24');
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(formatDay('2027-01-07'), 'Thu 7 January');
});
