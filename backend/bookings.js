// Books the whole trip, or nothing. No HTTP here, as in routes.js.
import { inspect } from '../js/trust.js';
import { failure, moment, noTrip, wrongStep } from './replies.js';

const RISK = ['clear', 'caution', 'stop'];

/** What is different about one chosen site since the visitor saw it, or null. A better verdict is no reason to stop. */
function compare({ site, report }, offer) {
  const was = { quote: site.quote, verdict: report.verdict };
  const now = { quote: offer.quote, verdict: inspect(offer).verdict };
  const worse = RISK.indexOf(now.verdict) > RISK.indexOf(was.verdict);
  return now.quote !== was.quote || worse ? { id: site.id, was, now } : null;
}

/** Why this trip can't be booked from its last checks, or null when it can. */
function refuse(trip) {
  if (!trip) return noTrip();
  if (trip.booking) return { status: 200, body: trip.booking }; // pressed twice
  if (!trip.check) return wrongStep('Check the sites before booking.');
  if (trip.check.total === null) return wrongStep('Rove found no safe site for part of this trip. Please check again.');
  return null;
}

/** `readOffers` reads every site and may wait. It leaves out a site that didn't answer. */
export function createBookingRoutes(store, { now = Date.now, readOffers = store.getOffers } = {}) {
  return {
    'POST /trips/:tripId/bookings': async ({ params, body }) => {
      const early = refuse(await store.getTrip(params.tripId));
      if (early) return early;
      if (typeof body?.checkId !== 'string' || typeof body.expectedTotal !== 'number') return failure(400, 'bad_request', 'Send checkId and expectedTotal, the price on the button.');

      const offers = Object.values(await readOffers()).flat();

      // Anything can have happened during that wait, so the trip is read again.
      const trip = await store.getTrip(params.tripId);
      const late = refuse(trip);
      if (late) return late;

      const { checkId, total, choices } = trip.check;
      const latest = choices.map(({ site }) => offers.find((offer) => offer.siteId === site.siteId));
      const missing = latest.findIndex((offer) => !offer);
      if (missing >= 0) return failure(502, 'site_unavailable', `${choices[missing].site.name} didn’t answer, so nothing was booked. Please try again.`, { siteId: choices[missing].site.siteId });
      const changes = choices.map((choice, i) => compare(choice, latest[i])).filter(Boolean);
      if (changes.length || body.checkId !== checkId || body.expectedTotal !== total) return failure(409, 'offer_changed', 'Something changed, so nothing was booked.', { changes });

      // The last word is inside updateTrip, where nobody else can change the trip, so two presses at once book once.
      let first = false;
      const after = await store.updateTrip(trip.tripId, (draft) => {
        if (draft.booking) return false; // another press booked it a moment ago
        const bookings = choices.map(({ site }) => ({ id: site.id, siteId: site.siteId, name: site.name, time: draft.stops.find((stop) => stop.id === site.id).time, price: site.quote }));
        draft.booking = { status: 'booked', bookedAt: moment(now()), total, bookings };
        draft.status = 'booked';
        first = true;
      });
      if (!after) return noTrip();
      return { status: first ? 201 : 200, body: after.booking };
    },
  };
}
