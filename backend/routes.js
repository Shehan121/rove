// What each request in docs/api.md does. Reading and sending is in app.js, so there is no HTTP here.
import { readRequest, addDays } from '../js/request.js';
import { route } from './sample.js';

/** Every error has this shape. The page acts on `code` and may show `message`. */
export const failure = (status, code, message, extra) => ({ status, body: { error: { code, message, ...extra } } });

const noTrip = () => failure(404, 'not_found', 'This trip has ended. Please start again.');
const moment = (ms) => new Date(ms).toISOString().replace(/\.\d+/, '');

const start = ({ tripId, flightRef, status, request, stops, expires }) => ({ tripId, flightRef, status, request, stops, expires: moment(expires) });
const everything = (trip) => ({ ...start(trip), check: trip.check, booking: trip.booking, delay: trip.delay, plan: trip.plan, receipt: trip.receipt });

/** Reads the answers as the form does, one day looser at each end because the visitor's time zone is unknown. */
function readAnswers(answers, today) {
  const [early, late] = [-1, 1].map((shift) => readRequest(answers, { trip: route, now: addDays(today, shift) }));
  return early.errors.day ? late : early;
}

/** One entry per request: 'METHOD /path' and a function that returns { status, body }. A `:name` in the path becomes a parameter. */
export function createRoutes(store, { now = Date.now } = {}) {
  return {
    'GET /health': () => ({ status: 200, body: { status: 'ok' } }),

    'GET /offers': () => ({ status: 200, body: { offers: store.getOffers() } }),

    'GET /sites/:siteId/offer': ({ params }) => {
      const offer = store.getOffer(params.siteId);
      return offer ? { status: 200, body: offer } : failure(404, 'not_found', 'There is no demo site with that name.');
    },

    'POST /trips': ({ body }) => {
      const { from, to, day, budget } = body ?? {};
      if (![from, to, day].every((answer) => typeof answer === 'string') || typeof budget !== 'number') {
        return failure(400, 'bad_request', 'Send from, to and day as text, and budget as a number.');
      }
      const { request, errors } = readAnswers({ from, to, day, budget }, moment(now()).slice(0, 10));
      if (!request) return failure(422, 'invalid_fields', 'Some answers need a change.', { fields: errors });
      return { status: 201, body: start(store.createTrip(request)) };
    },

    'GET /trips/:tripId': ({ params }) => {
      const trip = store.getTrip(params.tripId);
      return trip ? { status: 200, body: everything(trip) } : noTrip();
    },

    'POST /trips/:tripId/reset': ({ params }) => {
      const trip = store.resetTrip(params.tripId);
      return trip ? { status: 200, body: start(trip) } : noTrip();
    },
  };
}
