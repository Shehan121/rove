import test from 'node:test';
import assert from 'node:assert/strict';
import { backendFor, resumeJourney, sampleJourney, startJourney } from '../js/journey.js';
import { addDays, today } from '../js/request.js';
import { startBackend } from './start-backend.js';

const request = { from: 'New York', to: 'Lisbon', day: addDays(today(), 14), budget: 600 };
const backend = async (t, options) => { const it = await startBackend(options); t.after(it.stop); return it; };
const refused = (code, more = () => true) => (problem) => problem.code === code && more(problem);

/** Everything the page does, in order. Returns what the visitor would see. */
async function wholeTrip(journey) {
  const seen = { offers: Object.values(await journey.offers()).map((list) => list.map((o) => o.name)), stops: journey.stops };
  const checked = await journey.check();
  seen.sites = checked.choices.map((c) => [c.site.name, c.report.verdict, c.stopped.map((s) => s.site.name)]);
  seen.booked = (await journey.book(checked)).total;
  seen.landing = (await journey.delay(180)).landing;
  const plan = await journey.plan();
  seen.fixes = plan.fixes;
  await journey.raise(plan.cost + 3);
  await assert.rejects(journey.approve(plan), refused('plan_changed', (p) => { seen.changes = p.changes; seen.newCost = p.plan.cost; seen.next = p.plan; return true; }));
  seen.done = (await journey.approve(seen.next)).status;
  delete seen.next;
  return seen;
}

test('a trip on the backend is the same as one on the sample data', async (t) => {
  const { address } = await backend(t);
  const live = await startJourney(request, address);
  assert.equal(live.sample, false);
  const seen = await wholeTrip(live);
  assert.deepEqual(seen, await wholeTrip(sampleJourney(request)));
  assert.deepEqual([seen.booked, seen.landing, seen.newCost, seen.done], [534, 1265, 15, 'repaired']);
});
test('a trip knows whether this Rove has the demo controls', async (t) => {
  const { address } = await backend(t);
  assert.equal((await startJourney(request, address)).demo, true);
  assert.equal(sampleJourney(request).demo, true, 'the sample data is itself a demo');
  const off = await startBackend({ demo: false });
  t.after(off.stop);
  const strict = await startJourney(request, off.address);
  assert.equal(strict.demo, false);
  await assert.rejects(strict.delay(180), refused('not_found'), 'the control is gone, so nothing can make the flight late');
});
test('without an address nothing is asked, and the sample data is used', async () => {
  const journey = await startJourney(request, '', { get: () => assert.fail('asked') });
  assert.deepEqual([journey.sample, journey.instead], [true, undefined]);
});
test('the sample data steps in only when a trip can’t start', async (t) => {
  const offline = async () => { throw new TypeError('offline'); };
  const broken = async () => new Response(JSON.stringify({ error: { code: 'server_error', message: 'x' } }), { status: 500 });
  const waking = async () => new Response('<h1>502</h1>', { status: 502 }); // a host's own page
  const hang = (url, { signal }) => new Promise((_, fail) => { const alive = setTimeout(() => {}, 5000); signal.addEventListener('abort', () => { clearTimeout(alive); fail(signal.reason); }); });
  for (const get of [offline, broken, waking, hang]) assert.equal((await startJourney(request, 'http://b.test', { get, wait: 20 })).instead, true);

  const { address, stop } = await backend(t);
  const journey = await startJourney(request, address);
  await journey.check();
  stop();
  await assert.rejects(journey.check(), refused('offline'));
});
test('a refused answer reaches the form', async (t) => {
  const { address } = await backend(t);
  await assert.rejects(startJourney({ ...request, budget: 0 }, address), refused('invalid_fields', (p) => /budget/.test(p.fields.budget)));
  const { address: full } = await backend(t, { limits: { trips: 0 } });
  await assert.rejects(startJourney(request, full), refused('too_many_requests', (p) => p.retryAfter > 0));
});
test('a lost reply is asked for once more, and nothing is booked twice', async (t) => {
  const { address } = await backend(t);
  const asked = [];
  let lose = true;
  const get = async (url, options) => {
    const reply = await fetch(url, options);
    asked.push(reply.status);
    if (url.endsWith('/bookings') && lose) { lose = false; throw new TypeError('lost'); }
    return reply;
  };
  const journey = await startJourney(request, address, { get });
  assert.equal((await journey.book(await journey.check())).total, 534);
  assert.deepEqual(asked, [201, 200, 201, 200]); // booked once, then the same booking again
});
test('an old plan brings a new one', async (t) => {
  let time = Date.now();
  const { address } = await backend(t, { now: () => time });
  const journey = await startJourney(request, address);
  await journey.book(await journey.check());
  await journey.delay(60);
  const plan = await journey.plan();
  time += 11 * 60_000;
  await assert.rejects(journey.approve(plan), refused('plan_expired', (p) => p.changes.length === 0 && p.plan.planId !== plan.planId));
});
test('requests carry no cookies and no more than the four answers', async () => {
  const sent = [];
  await startJourney(request, 'http://b.test', { get: async (url, options) => { sent.push([url, options.credentials, JSON.parse(options.body)]); throw new TypeError('offline'); } });
  assert.deepEqual(sent, [['http://b.test/trips', 'omit', request]]);
});
test('only this computer can ask for the local backend', () => {
  assert.equal(backendFor({ hostname: 'localhost', search: '?backend' }, ''), 'http://localhost:4331');
  assert.equal(backendFor({ hostname: 'localhost', search: '' }, ''), '');
  assert.equal(backendFor({ hostname: 'localhost', search: '' }, 'https://b.test'), '', 'a page on this computer leaves the public backend alone');
  assert.equal(backendFor({ hostname: 'localhost', search: '?backend' }, 'https://b.test'), 'http://localhost:4331');
  assert.equal(backendFor({ hostname: '127.0.0.1', search: '' }, 'http://127.0.0.1:5000'), 'http://127.0.0.1:5000');
  assert.equal(backendFor({ hostname: 'shehan121.github.io', search: '?backend=http://evil.test' }, ''), '');
  assert.equal(backendFor({ hostname: 'shehan121.github.io', search: '' }, 'https://b.test'), 'https://b.test');
});

/** What a refresh does: only the saved text is left, and the trip is opened from it again. */
const refresh = (journey, address, options) => resumeJourney(JSON.parse(JSON.stringify(journey.saved())), address, options);

for (const live of [true, false]) {
  test(`a refresh at any step finds the same trip on ${live ? 'the backend' : 'the sample data'}`, async (t) => {
    const address = live ? (await backend(t)).address : '';
    let journey = await startJourney(request, address);
    const now = async () => {
      journey = await refresh(journey, address);
      assert.deepEqual([journey.sample, journey.request, journey.demo, journey.stops.length], [!live, request, true, 4]);
      return journey.soFar();
    };
    const nothing = { check: null, booked: false, delay: null, plan: null, repaired: false };
    assert.deepEqual(await now(), nothing);
    const check = await journey.check();
    assert.deepEqual(await now(), { ...nothing, check });
    await journey.book(check);
    assert.deepEqual(await now(), { ...nothing, check, booked: true });
    await journey.delay(180);
    assert.deepEqual(await now(), { ...nothing, check, booked: true, delay: 180 });
    const plan = await journey.plan();
    assert.deepEqual((await now()).plan, plan);
    await journey.raise(plan.cost + 3);
    await now();
    let next;
    await assert.rejects(journey.approve(plan), refused('plan_changed', (p) => { next = p.plan; return true; }), 'the raised price is remembered too');
    assert.deepEqual((await now()).plan, next);
    await journey.approve(next);
    assert.deepEqual(await now(), { check, booked: true, delay: 180, plan: next, repaired: true });
  });
}
test('a live trip keeps only its id, and a stand-in trip stays one', async (t) => {
  const { address } = await backend(t);
  const live = await startJourney(request, address);
  assert.deepEqual(Object.keys(live.saved()), ['tripId']);
  const offline = async () => { throw new TypeError('offline'); };
  const standIn = await startJourney(request, address, { get: offline });
  assert.equal((await refresh(standIn, address, { get: () => assert.fail('asked') })).instead, true);
  await assert.rejects(refresh(live, address, { get: offline }), refused('offline'), 'the page offers to try again');
});
test('a trip that ended, or can’t be read, gives the form', async (t) => {
  const { address } = await backend(t);
  const never = { get: () => assert.fail('asked') };
  assert.equal(await resumeJourney({ tripId: 'trp_gone' }, address), null);
  assert.equal(await resumeJourney({ tripId: 'trp_gone' }, '', never), null);
  for (const odd of [null, 'x', {}, { tripId: '../health' }, { tripId: 5 }, { sample: {} }]) assert.equal(await resumeJourney(odd, address, never), null);
});
