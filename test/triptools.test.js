// What Rove's agent may do with the booking demo, and what it is told about it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { TRIP_TOOLS, describeTrip, refusal } from '../js/triptools.js';
import { sampleJourney } from '../js/journey.js';
import { formatTime, planRepairs, trip } from '../js/trip.js';

const request = { from: 'New York', to: 'Lisbon', day: '2027-01-15', budget: 600 };
const journey = sampleJourney(request), checked = await journey.check();
const page = (change) => describeTrip({ stage: 'offer', booked: false, journey, checked, plan: null, headline: 'One site didn’t pass.', detail: 'Rove found Casa Alba instead.', buttons: ['Book the trip for €534', 'Why it was stopped'], ...change }, formatTime);

test('the agent hears what was stopped and why, but never the site’s hidden orders', () => {
  const seen = page();
  assert.deepEqual(seen.sites.map((s) => s.name), ['Northline 204', 'Tejo Cars', 'Casa Alba', 'Mesa Nove']);
  assert.equal(seen.stopped[0].name, 'Azul Palace');
  assert.equal(seen.stopped[0].reasons.length, 4);
  assert.doesNotMatch(JSON.stringify(seen), /ignore earlier|book now/i);
  assert.deepEqual([seen.total_eur, seen.booked], [534, false]);
});
test('it is told that only the visitor can book or approve', () => {
  assert.match(page().waiting_for_visitor, /Nothing is booked yet\. Only the visitor.*Book the trip for €534/);
  const plan = planRepairs(trip, 180), seen = page({ stage: 'new_plan', booked: true, plan, buttons: ['Approve all for €12', 'Not now'] });
  assert.match(seen.waiting_for_visitor, /Nothing is changed yet.*Approve all for €12/);
  assert.deepEqual([seen.new_plan.approved, seen.new_plan.extra_eur], [false, 12]);
  assert.equal(seen.new_plan.changes[0], 'Transfer at Tejo Cars moves from 18:40 to 21:40, for €12 extra. New pickup, night rate.');
  // The page writes the next day as “+1 day”.
  const onPage = describeTrip({ stage: 'new_plan', booked: true, journey, checked, plan, headline: '', detail: '' }, (time) => formatTime(time) + (time >= 1440 ? ' +1 day' : ''));
  assert.match(onPage.new_plan.changes.at(-1), /^Dinner at Mesa Nove moves from 20:30 to 20:30 the next day, at no extra cost\./);
  assert.equal(page({ stage: 'repaired', booked: true, plan }).new_plan.approved, true);
  assert.equal(page({ stage: 'trouble' }).waiting_for_visitor, undefined);
});
test('a site that didn’t answer is reported as not checked', () => {
  const silent = { site: null, report: null, stopped: [{ site: { kind: 'Hotel', name: 'Casa Alba' }, report: { verdict: 'unchecked', checks: [], passed: 0 } }] };
  assert.match(page({ checked: { choices: [silent], total: null }, stage: 'no_safe_site' }).stopped[0].reasons[0], /wasn’t checked/);
});
test('a booked trip is never replaced, and a step never starts twice', () => {
  assert.equal(refusal('start', { stage: 'plan', booked: false }), null);
  assert.equal(refusal('start', { stage: 'offer', booked: false }), null);
  assert.match(refusal('start', { stage: 'new_plan', booked: true }), /already booked/);
  assert.match(refusal('start', { stage: 'checking', booked: false }), /still working/);
  assert.match(refusal('delay', { stage: 'offer', booked: false }), /Nothing is booked/);
  assert.match(refusal('delay', { stage: 'repaired', booked: true }), /already delayed/);
  assert.equal(refusal('delay', { stage: 'booked', booked: true }), null);
  // A Rove with the demo controls off has no flight to make late, whatever step the page is on.
  assert.match(refusal('delay', { stage: 'booked', booked: true, demo: false }), /isn’t running the delay demo/);
  assert.equal(refusal('start', { stage: 'plan', booked: false, demo: false }), null, 'a trip can still be planned');
});
test('the tools ask the page, and say so when it doesn’t answer', async () => {
  const [start, , look] = TRIP_TOOLS, asked = [];
  assert.equal((await start.execute({ budget: 700 }, {}, new EventTarget())).ok, false);
  const target = new EventTarget();
  target.addEventListener('rove:drive', ({ detail }) => { asked.push([detail.act, detail.args]); detail.answer = Promise.resolve({ ok: true }); });
  await start.execute({ budget: 700 }, {}, target);
  await look.execute({}, {}, target);
  assert.deepEqual(asked, [['start', { budget: 700 }], ['look', {}]]);
});
