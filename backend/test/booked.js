import { chooseSites } from '../../js/trust.js';
import { serve } from './serve.js';
import { createRoutes } from '../routes.js';
import { createStore } from '../store.js';

/** A server with an empty store. The clock starts on 28 December 2026. `readOffers` can stand in for the demo sites, and `demo` switches the demo controls. */
export async function withServer(t, { readOffers, demo } = {}) {
  const clock = { time: Date.parse('2026-12-28T14:00:00Z') };
  const now = () => clock.time;
  const store = createStore({ now });
  const fetchIt = await serve(t, { routes: createRoutes(store, { now, readOffers, demo }) });
  const send = async (method, path, body) => {
    const reply = await fetchIt(path, { method, body: body === undefined ? undefined : JSON.stringify(body) });
    return { status: reply.status, body: await reply.json() };
  };
  const start = () => store.createTrip({ from: 'New York', to: 'Lisbon', day: '2027-01-07', budget: 600 });
  /** Saves the checks directly, so a test can name them or change them in the middle of another request. */
  const check = async (trip, checkId = 'chk_1') => store.updateTrip((trip ?? await start()).tripId, (draft) => {
    const choices = chooseSites(store.getOffers());
    draft.check = { checkId, checkedAt: '2026-12-28T14:00:00Z', total: choices.reduce((sum, c) => sum + c.site.quote, 0), choices };
    draft.status = 'checked';
  });
  const press = (trip, body = {}) => send('POST', `/trips/${trip.tripId}/bookings`, { checkId: trip.check?.checkId ?? 'chk_1', expectedTotal: 534, ...body });
  const book = async () => { const trip = await check(); await press(trip); return store.getTrip(trip.tripId); };
  return { clock, store, send, start, check, press, book };
}

/** The same, with one booked trip in it. */
export async function withBookedTrip(t, options) {
  const it = await withServer(t, options);
  return { ...it, trip: await it.book() };
}
