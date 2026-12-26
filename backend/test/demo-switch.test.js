import test from 'node:test';
import assert from 'node:assert/strict';
import { readSwitch } from '../app.js';
import { DEMO_CONTROLS, createRepairRoutes } from '../repairs.js';
import { createStore } from '../store.js';
import { withBookedTrip } from './booked.js';

test('the setting is on unless it says off, and a typo stops the start', async () => {
  assert.equal(readSwitch('DEMO_CONTROLS'), true);
  assert.equal(readSwitch('DEMO_CONTROLS', 'on'), true);
  assert.equal(readSwitch('DEMO_CONTROLS', 'off'), false);
  for (const typo of ['', 'Off', 'false', 'no', '0']) {
    assert.throws(() => readSwitch('DEMO_CONTROLS', typo), /DEMO_CONTROLS/, `"${typo}" should not quietly leave the controls open`);
  }
});

test('with the controls on, the flight can be delayed and the taxi price raised', async (t) => {
  const { send, trip } = await withBookedTrip(t, { demo: true });
  assert.equal((await send('PUT', `/trips/${trip.tripId}/delay`, { delay: 180 })).status, 200);
  assert.equal((await send('PUT', `/trips/${trip.tripId}/night-rate`, { nightRate: 15 })).status, 200);
});

test('with the controls off, both answer not_found and the trip is untouched', async (t) => {
  const { send, store, trip } = await withBookedTrip(t, { demo: false });
  for (const [path, body] of [['delay', { delay: 180 }], ['night-rate', { nightRate: 15 }]]) {
    const reply = await send('PUT', `/trips/${trip.tripId}/${path}`, body);
    assert.equal(reply.status, 404, path);
    assert.equal(reply.body.error.code, 'not_found');
  }
  const after = await store.getTrip(trip.tripId);
  assert.equal(after.delay, null);
  assert.equal(after.nightRate, null);
  assert.equal(after.status, 'booked');
});

test('everything else works the same with the controls off', async (t) => {
  const { send, trip } = await withBookedTrip(t, { demo: false });
  for (const path of ['/health', '/offers', `/trips/${trip.tripId}`, `/flights/${trip.flightRef}`]) {
    assert.equal((await send('GET', path)).status, 200, path);
  }
  assert.equal((await send('POST', `/trips/${trip.tripId}/plans`)).body.error.code, 'wrong_step', 'there is no delay to repair');
  const names = Object.keys(createRepairRoutes(createStore(), { demo: false }));
  assert.deepEqual(names.filter((name) => DEMO_CONTROLS.includes(name)), []);
  assert.ok(names.includes('GET /flights/:flightRef'), 'the airline site can still read the flight');
});

test('a trip says which kind of Rove it came from', async (t) => {
  for (const demo of [true, false]) {
    const { send, trip } = await withBookedTrip(t, { demo });
    assert.equal((await send('GET', `/trips/${trip.tripId}`)).body.demo, demo);
    const made = await send('POST', '/trips', { from: 'New York', to: 'Lisbon', day: '2027-01-07', budget: 600 });
    assert.equal(made.body.demo, demo, 'a new trip says so too');
  }
});
