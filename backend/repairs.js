// What happens when the flight is late. No HTTP here, as in routes.js.
import { failure, noTrip, wrongStep } from './replies.js';

export const DELAYS = [60, 180, 360]; // the demo's 1, 3 and 6 hours

/** The flight as the airline site and the page see it. */
function flightStatus({ stops, request, delay }) {
  const { name, time: scheduled } = stops.find((stop) => stop.id === 'flight');
  return { name, day: request.day, scheduled, landing: scheduled + (delay ?? 0), delay: delay ?? 0 };
}

export function createRepairRoutes(store) {
  return {
    'GET /flights/:flightRef': ({ params }) => {
      const trip = store.findByFlight(params.flightRef);
      return trip ? { status: 200, body: flightStatus(trip) } : failure(404, 'not_found', 'There is no flight with that reference.');
    },

    'PUT /trips/:tripId/delay': ({ params, body }) => {
      const trip = store.getTrip(params.tripId);
      if (!trip) return noTrip();
      if (!DELAYS.includes(body?.delay)) return failure(400, 'bad_request', `Send a delay of ${DELAYS.join(', ')} minutes.`);
      if (trip.status !== 'booked') return wrongStep(trip.status === 'repaired' ? 'This trip is already repaired.' : 'Book the trip before delaying the flight.');
      // The same delay again changes nothing. A different one cancels the plan made for the old one.
      const late = store.updateTrip(trip.tripId, (draft) => {
        if (draft.delay !== body.delay) Object.assign(draft, { delay: body.delay, plan: null });
      });
      return { status: 200, body: flightStatus(late) };
    },
  };
}
