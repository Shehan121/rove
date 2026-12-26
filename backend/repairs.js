// What happens when the flight is late. No HTTP here, as in routes.js.
import { findChanges, isNextDay, planRepairs } from '../js/trip.js';
import { failure, moment, noTrip, wrongStep } from './replies.js';
import { findTable } from './sites.js';
import { secret } from './store.js';

export const DELAYS = [60, 180, 360]; // the demo's 1, 3 and 6 hours
// The two requests that only a demo needs. A real product switches them off, and then they are not routes at all.
export const DEMO_CONTROLS = ['PUT /trips/:tripId/delay', 'PUT /trips/:tripId/night-rate'];
const PLAN_LIFETIME = 10 * 60 * 1000;

/** The flight as the airline site and the page see it. */
function flightStatus({ stops, request, delay }) {
  const { name, time: scheduled } = stops.find((stop) => stop.id === 'flight');
  return { name, day: request.day, scheduled, landing: scheduled + (delay ?? 0), delay: delay ?? 0 };
}

/** The repairs for a trip's delay right now, or null when the restaurant has no table left. Changes nothing. */
function workOut(trip, free) {
  // `nightRate` is null until the demo raises it, and then the page's own price applies.
  const plan = planRepairs(trip, trip.delay, { nightRate: trip.nightRate ?? undefined });
  const dinner = plan.fixes.find((fix) => fix.id === 'dinner');
  if (!dinner) return plan;
  const time = findTable(dinner.time, free);
  if (time === null) return null;
  const moved = time === dinner.time ? dinner : { ...dinner, time, note: isNextDay(time) ? 'Another table tomorrow' : 'Later table tonight' };
  return { ...plan, fixes: plan.fixes.map((fix) => (fix === dinner ? moved : fix)) };
}

/** What an approved plan changed, and what the trip costs now. */
function writeReceipt({ stops, booking, plan }, approvedAt) {
  const changed = plan.fixes.map(({ id, time, cost, note }) => {
    const stop = stops.find((s) => s.id === id);
    return { id, name: stop.name, was: stop.time, now: time, cost, note };
  });
  return { planId: plan.planId, approvedAt, landing: plan.landing, changed, booked: booking.total, extra: plan.cost, total: booking.total + plan.cost };
}

const noTable = () => failure(502, 'site_unavailable', 'The restaurant has no free table. Please try again.', { siteId: 'mesa-nove' });

/** `demo` keeps the controls in DEMO_CONTROLS. Without them a late flight can still be seen, but nothing here can make one. */
export function createRepairRoutes(store, { now = Date.now, free, demo = true } = {}) {
  /** Saves a new plan on the trip. Only the newest one counts. */
  const savePlan = async (tripId, plan) => (await store.updateTrip(tripId, (draft) => {
    draft.plan = { planId: secret('pln'), ...plan, expires: moment(now() + PLAN_LIFETIME) };
  }))?.plan;

  const routes = {
    'GET /flights/:flightRef': async ({ params }) => {
      const trip = await store.findByFlight(params.flightRef);
      return trip ? { status: 200, body: flightStatus(trip) } : failure(404, 'not_found', 'There is no flight with that reference.');
    },

    'PUT /trips/:tripId/delay': async ({ params, body }) => {
      const trip = await store.getTrip(params.tripId);
      if (!trip) return noTrip();
      if (!DELAYS.includes(body?.delay)) return failure(400, 'bad_request', `Send a delay of ${DELAYS.join(', ')} minutes.`);
      if (trip.status !== 'booked') return wrongStep(trip.status === 'repaired' ? 'This trip is already repaired.' : 'Book the trip before delaying the flight.');
      // The same delay again changes nothing. A different one cancels the plan made for the old one.
      const late = await store.updateTrip(trip.tripId, (draft) => {
        if (draft.delay !== body.delay) Object.assign(draft, { delay: body.delay, plan: null });
      });
      return late ? { status: 200, body: flightStatus(late) } : noTrip();
    },

    'POST /trips/:tripId/plans': async ({ params }) => {
      const trip = await store.getTrip(params.tripId);
      if (!trip) return noTrip();
      if (trip.status !== 'booked' || !trip.delay) return wrongStep('There is no delay to repair.');
      const plan = workOut(trip, free);
      if (!plan) return noTable();
      const saved = await savePlan(trip.tripId, plan);
      return saved ? { status: 201, body: saved } : noTrip();
    },

    'POST /trips/:tripId/plans/:planId/approval': async ({ params, body }) => {
      const trip = await store.getTrip(params.tripId);
      if (!trip) return noTrip();
      if (typeof body?.expectedCost !== 'number') return failure(400, 'bad_request', 'Send expectedCost, the price on the button.');
      const approved = ({ receipt }) => ({ status: 200, body: { status: 'repaired', receipt } });
      if (trip.receipt?.planId === params.planId) return approved(trip); // pressed twice
      if (trip.status !== 'booked' || !trip.delay) return wrongStep(trip.status === 'repaired' ? 'This trip is already repaired.' : 'There is no delay to repair.');

      // Work it out again, so the visitor only ever approves what they saw. Nothing here waits, so two presses can't overlap.
      const latest = workOut(trip, free);
      if (!latest) return noTable();
      const seen = trip.plan?.planId === params.planId ? trip.plan : null;
      const changes = seen ? findChanges(seen, latest) : [];
      const refuse = async (code, message) => failure(409, code, message, { changes, plan: await savePlan(trip.tripId, latest) });
      if (!seen || changes.length || body.expectedCost !== seen.cost) return refuse('plan_changed', 'The plan changed, so nothing was approved.');
      if (Date.parse(seen.expires) <= now()) return refuse('plan_expired', 'That plan is too old, so nothing was approved.');

      // The last word is inside updateTrip, where nobody else can change the trip, so two presses at once approve once.
      const after = await store.updateTrip(trip.tripId, (draft) => {
        if (draft.receipt) return false; // another press approved it a moment ago
        draft.receipt = writeReceipt(draft, moment(now()));
        draft.status = 'repaired';
      });
      return after ? approved(after) : noTrip();
    },

    'PUT /trips/:tripId/night-rate': async ({ params, body }) => {
      const nightRate = body?.nightRate;
      if (!Number.isInteger(nightRate) || nightRate < 0 || nightRate > 100) return failure(400, 'bad_request', 'Send a night rate from 0 to 100 whole euros.');
      return (await store.updateTrip(params.tripId, (draft) => { draft.nightRate = nightRate; })) ? { status: 200, body: { nightRate } } : noTrip();
    },
  };
  // Switched off, each demo control answers not_found like any unknown address.
  return demo ? routes : Object.fromEntries(Object.entries(routes).filter(([name]) => !DEMO_CONTROLS.includes(name)));
}
