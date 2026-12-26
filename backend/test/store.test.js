import test from 'node:test';
import assert from 'node:assert/strict';
import { createStore } from '../store.js';
import { offers as siteOffers, inspect } from '../../js/trust.js';
import { trip as sample, planRepairs } from '../../js/trip.js';

const answers = { from: 'New York', to: 'Lisbon', day: '2027-01-07', budget: 600 };
const HOUR = 3600000;

test('the sample data matches the page', () => {
  const store = createStore();
  const bare = Object.fromEntries(Object.entries(store.getOffers()).map(([id, list]) => [id, list.map(({ siteId, ...offer }) => offer)]));
  assert.deepEqual(bare, siteOffers);
  assert.deepEqual(store.createTrip(answers).stops, sample.stops);
});

test('every site has its own name, including both hotels', () => {
  const store = createStore();
  assert.deepEqual(Object.values(store.getOffers()).flat().map((o) => o.siteId), ['northline', 'tejo-cars', 'azul-palace', 'casa-alba', 'mesa-nove']);
  assert.equal(inspect(store.getOffer('azul-palace')).verdict, 'stop');
  assert.equal(store.getOffer('unknown'), null);
});

test('a trip can be loaded, changed and reset', () => {
  const store = createStore();
  const fresh = store.createTrip(answers);
  assert.deepEqual(store.getTrip(fresh.tripId), fresh);

  store.updateTrip(fresh.tripId, (trip) => Object.assign(trip, { status: 'booked', booking: { total: 534 }, delay: 180, nightRate: 15, plan: planRepairs(trip, 180) }));
  const changed = store.getTrip(fresh.tripId);
  assert.deepEqual([changed.status, changed.booking.total, changed.delay, changed.plan.cost], ['booked', 534, 180, 12]);
  assert.equal(store.findByFlight(fresh.flightRef).delay, 180);

  assert.deepEqual(store.resetTrip(fresh.tripId), fresh);
  assert.deepEqual(store.getTrip(fresh.tripId), fresh);
});

test('one trip never affects another or the sample data', () => {
  const store = createStore();
  const [mine, theirs] = [store.createTrip(answers), store.createTrip(answers)];
  assert.notEqual(mine.tripId, theirs.tripId);
  store.updateTrip(mine.tripId, (trip) => { trip.delay = 360; trip.stops[0].time = 0; });
  assert.deepEqual(store.getTrip(theirs.tripId), theirs);
  assert.deepEqual(store.createTrip(answers).stops, sample.stops);
});

test('changing a copy changes nothing in the store', () => {
  const store = createStore();
  const trip = store.createTrip(answers);
  trip.stops[0].time = 0;
  store.getOffer('casa-alba').quote = 1;
  store.getOffers().hotel.pop();
  assert.deepEqual(store.getTrip(trip.tripId).stops, sample.stops);
  assert.equal(store.getOffer('casa-alba').quote, 94);
});

test('a change that fails halfway saves nothing', () => {
  const store = createStore();
  const trip = store.createTrip(answers);
  assert.throws(() => store.updateTrip(trip.tripId, (draft) => { draft.status = 'booked'; throw new Error('one booking failed'); }));
  assert.deepEqual(store.getTrip(trip.tripId), trip);
});

test('ended and crowded-out trips are gone completely, and changed ones keep their place', () => {
  let time = 0;
  const store = createStore({ now: () => time, most: 3 });
  const add = () => { time += HOUR; return store.createTrip(answers); };
  const there = (trips) => trips.map((trip) => [Boolean(store.getTrip(trip.tripId)), store.findByFlight(trip.flightRef)?.tripId === trip.tripId]);
  const [a, b, c] = [add(), add(), add()];
  store.updateTrip(a.tripId, (trip) => { trip.delay = 60; }); // still the oldest
  const d = add();
  assert.deepEqual(there([a, b, c, d]), [[false, false], [true, true], [true, true], [true, true]]);
  time = b.expires; // b has ended, c and d have not
  const e = store.createTrip(answers);
  assert.deepEqual(there([b, c, d, e]), [[false, false], [true, true], [true, true], [true, true]]);
});

test('a trip ends after 24 hours', () => {
  let time = 0;
  const store = createStore({ now: () => time });
  const { tripId, flightRef } = store.createTrip(answers);
  time = 24 * HOUR - 1;
  assert.ok(store.getTrip(tripId));
  time = 24 * HOUR;
  assert.equal(store.getTrip(tripId), null);
  assert.equal(store.findByFlight(flightRef), null);
  assert.equal(store.updateTrip(tripId, () => assert.fail('an ended trip was changed')), null);
  assert.equal(store.resetTrip(tripId), null);
});
