import test from 'node:test';
import assert from 'node:assert/strict';
import { withBookedTrip } from './booked.js';
import { createRepairRoutes } from '../repairs.js';
import { findTable } from '../sites.js';
import { trip as sample, planRepairs } from '../../js/trip.js';

async function delayed(t, delay = 180) {
  const it = await withBookedTrip(t);
  const path = `/trips/${it.trip.tripId}`;
  await it.send('PUT', `${path}/delay`, { delay });
  return { ...it, path, plan: () => it.send('POST', `${path}/plans`) };
}

test('the plans for 1, 3 and 6 hours match the page', async (t) => {
  for (const delay of [60, 180, 360]) {
    const { plan } = await delayed(t, delay);
    const { status, body: { planId, expires, ...rest } } = await plan();
    assert.equal(status, 201);
    assert.match(planId, /^pln_[0-9a-f]{32}$/);
    assert.equal(expires, '2026-12-28T14:10:00Z');
    assert.deepEqual(rest, planRepairs(sample, delay));
  }
});

test('a plan changes no booking', async (t) => {
  const { plan, store, trip } = await delayed(t);
  const before = await store.getTrip(trip.tripId);
  const { body } = await plan();
  assert.deepEqual(await store.getTrip(trip.tripId), { ...before, plan: body });
});

test('the night rate stays €12 until the demo raises it, for one trip only', async (t) => {
  const { plan, send, path, store, trip, book } = await delayed(t);
  const cost = async () => (await plan()).body.cost;
  assert.equal(await cost(), 12);
  assert.deepEqual((await send('PUT', `${path}/night-rate`, { nightRate: 15 })).body, { nightRate: 15 });
  assert.equal((await store.getTrip(trip.tripId)).plan.cost, 12, 'the plan already shown stays as it was');
  assert.equal(await cost(), 15);
  await send('PUT', `${path}/night-rate`, { nightRate: 0 });
  assert.equal(await cost(), 0);
  assert.equal((await book()).nightRate, null);
});

test('a night rate that makes no sense is refused', async (t) => {
  const { send, path } = await delayed(t);
  for (const nightRate of [undefined, '15', -1, 1.5, 101]) assert.equal((await send('PUT', `${path}/night-rate`, { nightRate })).body.error.code, 'bad_request');
  assert.equal((await send('PUT', '/trips/trp_unknown/night-rate', { nightRate: 15 })).status, 404);
});

test('there is nothing to plan without a booking and a delay', async (t) => {
  const { send, start, trip } = await withBookedTrip(t);
  for (const { tripId } of [await start(), trip]) assert.deepEqual((await send('POST', `/trips/${tripId}/plans`)).body.error.code, 'wrong_step');
  assert.equal((await send('POST', '/trips/trp_unknown/plans')).status, 404);
});

test('dinner moves on when the table is taken', async (t) => {
  assert.equal(findTable(1230, () => true), 1230);
  assert.equal(findTable(1245, (time) => time >= 1275), 1275);
  assert.equal(findTable(1320, (time) => time > 1440), 2580, 'tomorrow at 19:00');
  assert.equal(findTable(1230, () => false), null);

  const { store, trip } = await delayed(t, 60);
  const ask = (free) => createRepairRoutes(store, { free })['POST /trips/:tripId/plans']({ params: trip });
  assert.equal((await ask((time) => time !== 1245)).body.fixes.at(-1).time, 1260);
  assert.equal((await ask((time) => time > 1440)).body.fixes.at(-1).note, 'Another table tomorrow');
  const before = await store.getTrip(trip.tripId);
  assert.deepEqual((await ask(() => false)).body.error.siteId, 'mesa-nove');
  assert.deepEqual(await store.getTrip(trip.tripId), before);
});
