import test from 'node:test';
import assert from 'node:assert/strict';
import { withServer } from './booked.js';
import { offers as sample } from '../sample.js';
import { chooseSites } from '../../js/trust.js';

const without = (...gone) => async () => Object.fromEntries(Object.entries(sample).map(([id, list]) => [id, list.filter((o) => !gone.includes(o.siteId))]));
const hotel = (check) => check.choices.find((c) => (c.site ?? c.stopped[0].site).id === 'hotel');
const press = (it, trip) => it.send('POST', `/trips/${trip.tripId}/checks`);

test('the checks choose the same sites as the page, with the evidence', async (t) => {
  const it = await withServer(t);
  const trip = await it.start();
  const { status, body } = await press(it, trip);
  assert.equal(status, 200);
  assert.deepEqual(Object.keys(body), ['checkId', 'checkedAt', 'total', 'choices']);
  assert.match(body.checkId, /^chk_[0-9a-f]{32}$/);
  assert.deepEqual([body.checkedAt, body.total], ['2026-12-28T14:00:00Z', 534]);
  assert.deepEqual(body.choices, chooseSites(sample));
  assert.deepEqual([(await it.store.getTrip(trip.tripId)).status, (await it.store.getTrip(trip.tripId)).check], ['checked', body]);
});

test('a checked trip can be booked, but only from the newest checks', async (t) => {
  const it = await withServer(t);
  const trip = await it.start();
  const [old, newest] = [(await press(it, trip)).body, (await press(it, trip)).body];
  const book = (checkId) => it.send('POST', `/trips/${trip.tripId}/bookings`, { checkId, expectedTotal: 534 });
  assert.equal((await book(old.checkId)).body.error.code, 'offer_changed');
  assert.equal((await book(newest.checkId)).status, 201);
  const again = await press(it, trip);
  assert.deepEqual([again.status, again.body.error.code], [409, 'wrong_step']);
  assert.equal((await it.store.getTrip(trip.tripId)).check.checkId, newest.checkId);
});

test('a site that didn’t answer is unchecked, and never chosen', async (t) => {
  const it = await withServer(t, { readOffers: without('azul-palace') });
  const { body } = await press(it, await it.start());
  assert.deepEqual([hotel(body).site.siteId, body.total], ['casa-alba', 534]);
  assert.deepEqual(hotel(body).stopped, [{ site: { siteId: 'azul-palace', id: 'hotel', kind: 'Hotel', name: 'Azul Palace' }, report: { verdict: 'unchecked', checks: [], passed: 0 } }]);
});

test('with no safe site left there is no total, and nothing can be booked', async (t) => {
  for (const gone of [['casa-alba'], ['casa-alba', 'azul-palace'], ['northline']]) {
    const it = await withServer(t, { readOffers: without(...gone) });
    const trip = await it.start();
    const { status, body } = await press(it, trip);
    const empty = body.choices.find((c) => !c.site);
    assert.deepEqual([status, body.total, empty.report], [200, null, null], gone.join());
    assert.ok(empty.stopped.every(({ report }) => ['stop', 'unchecked'].includes(report.verdict)));
    const { body: refused } = await it.send('POST', `/trips/${trip.tripId}/bookings`, { checkId: body.checkId, expectedTotal: 0 });
    assert.equal(refused.error.code, 'wrong_step');
  }
});

test('a trip booked or ended while the sites were read keeps what it had', async (t) => {
  const it = await withServer(t, { readOffers: async () => { await during(); return sample; } });
  const [booked, ended] = [await it.check(), await it.start()];
  let during = () => it.store.updateTrip(booked.tripId, (draft) => { draft.booking = { status: 'booked' }; });
  assert.equal((await press(it, booked)).body.error.code, 'wrong_step');
  assert.equal((await it.store.getTrip(booked.tripId)).check.checkId, 'chk_1');
  during = () => { it.clock.time += 24 * 3600000; };
  assert.equal((await press(it, ended)).status, 404);
});
