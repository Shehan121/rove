// Keeps offers and trips in memory. Trips last a day, so nothing is written to disk and a restart clears them.
// A trip holds its own checks, booking, plan and receipt, so one visitor's changes can't reach another's.
import { randomBytes } from 'node:crypto';
import { offers, stops } from './sample.js';

const LIFETIME = 24 * 60 * 60 * 1000;
const MOST_TRIPS = 5000; // the oldest makes room, so the memory can't fill up
/** A long random name that nobody can guess. */
export const secret = (prefix) => `${prefix}_${randomBytes(16).toString('hex')}`;

/** What every trip looks like before anything has happened to it. */
const untouched = () => ({
  status: 'planned',
  stops: structuredClone(stops),
  check: null,
  booking: null,
  delay: null,
  nightRate: null, // the transfer's price for this trip, when the demo raises it
  plan: null,
  receipt: null,
});

/** `now` can be replaced in tests. Everything handed out is a copy, so only the store can change what it holds. */
export function createStore({ now = Date.now, most = MOST_TRIPS } = {}) {
  const trips = new Map(); // oldest first, because changing a trip keeps its place
  const flights = new Map(); // flightRef to tripId, so the airline site's question needs no search
  const live = (trip) => (trip && trip.expires > now() ? trip : null);
  const copy = (trip) => (trip ? structuredClone(trip) : null);

  /** Removes ended trips, and the oldest when there is no room for one more. It stops at the first trip that can stay. */
  function makeRoom() {
    for (const [tripId, trip] of trips) {
      if (live(trip) && trips.size < most) return;
      trips.delete(tripId);
      flights.delete(trip.flightRef);
    }
  }

  /** Changes a trip completely or not at all: if `change` throws, nothing is saved. `change` can't wait for anything. */
  function updateTrip(tripId, change) {
    const draft = copy(live(trips.get(tripId)));
    if (!draft) return null;
    change(draft);
    trips.set(tripId, draft);
    return copy(draft);
  }

  return {
    getOffers: () => structuredClone(offers),
    getOffer: (siteId) => structuredClone(Object.values(offers).flat().find((offer) => offer.siteId === siteId) ?? null),

    /** Keeps only these four answers, so personal details can't be stored even if someone sends them. */
    createTrip({ from, to, day, budget }) {
      makeRoom();
      const trip = { tripId: secret('trp'), flightRef: secret('flt'), request: { from, to, day, budget }, expires: now() + LIFETIME, ...untouched() };
      trips.set(trip.tripId, trip);
      flights.set(trip.flightRef, trip.tripId);
      return copy(trip);
    },
    getTrip: (tripId) => copy(live(trips.get(tripId))),
    findByFlight: (flightRef) => copy(live(trips.get(flights.get(flightRef)))),
    updateTrip,
    /** Back to the start, with the same addresses, answers and expiry. */
    resetTrip: (tripId) => updateTrip(tripId, (trip) => { Object.assign(trip, untouched()); }),
  };
}
