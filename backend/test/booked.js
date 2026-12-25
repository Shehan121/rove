import { serve } from './serve.js';
import { createRoutes } from '../routes.js';
import { createStore } from '../store.js';

/** A server with one booked trip in it, saved as docs/api.md describes the bookings reply. The clock starts on 28 December 2026. */
export async function withBookedTrip(t) {
  const clock = { time: Date.parse('2026-12-28T14:00:00Z') };
  const now = () => clock.time;
  const store = createStore({ now });
  const fetchIt = await serve(t, { routes: createRoutes(store, { now }) });
  const send = async (method, path, body) => {
    const reply = await fetchIt(path, { method, body: body === undefined ? undefined : JSON.stringify(body) });
    return { status: reply.status, body: await reply.json() };
  };
  const start = () => store.createTrip({ from: 'New York', to: 'Lisbon', day: '2027-01-07', budget: 600 });
  const book = () => store.updateTrip(start().tripId, (trip) => {
    const prices = { flight: 412, transfer: 28, hotel: 94, dinner: 0 };
    trip.status = 'booked';
    trip.booking = { status: 'booked', bookedAt: '2026-12-28T14:01:00Z', total: 534, bookings: trip.stops.map(({ id, name, time }) => ({ id, name, time, price: prices[id] })) };
  });
  return { clock, store, send, start, book, trip: book() };
}
