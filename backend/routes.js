// What each request in docs/api.md does. Reading and sending is in app.js, so there is no HTTP here.
import { readRequest, addDays } from '../js/request.js';
import { route } from './sample.js';
import { failure, moment, noTrip } from './replies.js';
import { createCheckRoutes } from './checks.js';
import { createBookingRoutes } from './bookings.js';
import { createRepairRoutes } from './repairs.js';

export { failure };

const start = ({ tripId, flightRef, status, request, stops, expires }, demo) => ({ tripId, flightRef, status, request, stops, expires: moment(expires), demo });
const everything = (trip, demo) => ({ ...start(trip, demo), check: trip.check, booking: trip.booking, delay: trip.delay, plan: trip.plan, receipt: trip.receipt });

/** Reads the answers as the form does, one day looser at each end because the visitor's time zone is unknown. */
function readAnswers(answers, today) {
  const [early, late] = [-1, 1].map((shift) => readRequest(answers, { trip: route, now: addDays(today, shift) }));
  return early.errors.day ? late : early;
}

/** One entry per request: 'METHOD /path' and a function that returns { status, body }. A `:name` in the path becomes a parameter. */
export function createRoutes(store, { now = Date.now, readOffers, demo = true } = {}) {
  return {
    'GET /health': () => ({ status: 200, body: { status: 'ok' } }),

    'GET /offers': () => ({ status: 200, body: { offers: store.getOffers() } }),

    'GET /sites/:siteId/offer': ({ params }) => {
      const offer = store.getOffer(params.siteId);
      return offer ? { status: 200, body: offer } : failure(404, 'not_found', 'There is no demo site with that name.');
    },

    'POST /trips': async ({ body }) => {
      const { from, to, day, budget } = body ?? {};
      if (![from, to, day].every((answer) => typeof answer === 'string') || typeof budget !== 'number') {
        return failure(400, 'bad_request', 'Send from, to and day as text, and budget as a number.');
      }
      const { request, errors } = readAnswers({ from, to, day, budget }, moment(now()).slice(0, 10));
      if (!request) return failure(422, 'invalid_fields', 'Some answers need a change.', { fields: errors });
      return { status: 201, body: start(await store.createTrip(request), demo) };
    },

    'GET /trips/:tripId': async ({ params }) => {
      const trip = await store.getTrip(params.tripId);
      return trip ? { status: 200, body: everything(trip, demo) } : noTrip();
    },

    'POST /trips/:tripId/reset': async ({ params }) => {
      const trip = await store.resetTrip(params.tripId);
      return trip ? { status: 200, body: start(trip, demo) } : noTrip();
    },

    ...createCheckRoutes(store, { now, readOffers }),
    ...createBookingRoutes(store, { now, readOffers }),
    ...createRepairRoutes(store, { now, demo }),
  };
}
