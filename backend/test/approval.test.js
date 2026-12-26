import test from 'node:test';
import assert from 'node:assert/strict';
import { withBookedTrip } from './booked.js';

async function planned(t, delay = 180) {
  const it = await withBookedTrip(t);
  const path = `/trips/${it.trip.tripId}`;
  await it.send('PUT', `${path}/delay`, { delay });
  const plan = (await it.send('POST', `${path}/plans`)).body;
  const approve = (planId = plan.planId, expectedCost = plan.cost) => it.send('POST', `${path}/plans/${planId}/approval`, { expectedCost });
  return { ...it, path, plan, approve, saved: () => it.store.getTrip(it.trip.tripId) };
}

/** Nothing was approved, and the reply carries a plan that can be. */
async function refused({ approve, saved }, reply, code, changed) {
  assert.deepEqual([reply.status, reply.body.error.code], [409, code]);
  assert.deepEqual(reply.body.error.changes.map((c) => c.id), changed);
  const kept = await saved();
  assert.deepEqual([kept.status, kept.receipt], ['booked', null]);
  const { planId, cost } = reply.body.error.plan;
  assert.equal((await approve(planId, cost)).status, 200);
}

test('one approval applies the whole plan, with the receipt in docs/api.md', async (t) => {
  const { approve, plan, saved } = await planned(t);
  const { status, body } = await approve();
  assert.equal(status, 200);
  assert.deepEqual(body, { status: 'repaired', receipt: {
    planId: plan.planId, approvedAt: '2026-12-28T14:00:00Z', landing: 1265,
    changed: [
      { id: 'transfer', name: 'Tejo Cars', was: 1120, now: 1300, cost: 12, note: 'New pickup, night rate' },
      { id: 'hotel', name: 'Casa Alba', was: 1155, now: 1335, cost: 0, note: 'Room held for late arrival' },
      { id: 'dinner', name: 'Mesa Nove', was: 1230, now: 2670, cost: 0, note: 'Same table tomorrow' },
    ],
    booked: 534, extra: 12, total: 546,
  } });
  assert.equal((await saved()).status, 'repaired');
});

test('pressing twice, even at once, has no extra effect', async (t) => {
  const { approve, clock, saved } = await planned(t);
  const [first, second] = await Promise.all([approve(), approve()]);
  const after = await saved();
  clock.time += 60 * 60 * 1000;
  for (const reply of [second, await approve()]) assert.deepEqual(reply, first);
  assert.deepEqual(await saved(), after);
});

test('a raised price is refused, and the new plan can be approved', async (t) => {
  const it = await planned(t);
  await it.send('PUT', `${it.path}/night-rate`, { nightRate: 15 });
  const reply = await it.approve();
  assert.deepEqual(reply.body.error.changes[0], { id: 'transfer', was: it.plan.fixes[0], now: { ...it.plan.fixes[0], cost: 15 } });
  await refused(it, reply, 'plan_changed', ['transfer']);
  assert.equal((await it.saved()).receipt.total, 549);
});

test('a plan lasts ten minutes', async (t) => {
  const it = await planned(t);
  it.clock.time += 10 * 60 * 1000;
  await refused(it, await it.approve(), 'plan_expired', []);
});

test('the price on the button must be the plan’s price', async (t) => {
  const it = await planned(t);
  await refused(it, await it.approve(it.plan.planId, 0), 'plan_changed', []);
});

test('an older plan, or one for another delay, is refused', async (t) => {
  const older = await planned(t);
  await older.send('POST', `${older.path}/plans`);
  await refused(older, await older.approve(), 'plan_changed', []);
  const other = await planned(t);
  await other.send('PUT', `${other.path}/delay`, { delay: 360 });
  await refused(other, await other.approve(), 'plan_changed', []);
});

test('approving without a price, a delay or a trip changes nothing', async (t) => {
  const { send, path, plan, saved, start } = await planned(t);
  const before = await saved();
  const code = async (where, body) => (await send('POST', `${where}/plans/${plan.planId}/approval`, body)).body.error.code;
  for (const body of [undefined, {}, { expectedCost: '12' }]) assert.equal(await code(path, body), 'bad_request');
  assert.equal(await code(`/trips/${(await start()).tripId}`, { expectedCost: 12 }), 'wrong_step');
  assert.equal(await code('/trips/trp_unknown', { expectedCost: 12 }), 'not_found');
  assert.deepEqual(await saved(), before);
});

test('a repaired trip can’t be repaired again until it is reset', async (t) => {
  const { approve, send, path } = await planned(t);
  await approve();
  for (const [method, where, body] of [['POST', 'plans'], ['PUT', 'delay', { delay: 60 }], ['POST', 'plans/pln_other/approval', { expectedCost: 12 }]]) {
    assert.equal((await send(method, `${path}/${where}`, body)).body.error.code, 'wrong_step');
  }
  const { body } = await send('POST', `${path}/reset`);
  assert.equal(body.status, 'planned');
});
