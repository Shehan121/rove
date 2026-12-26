// The real backend with a stand-in for the one request it doesn't have yet, POST /trips/{tripId}/checks (#22).
// Remove the stand-in once that exists, so the tests use the real one.
import { once } from 'node:events';
import { createApp } from '../backend/app.js';
import { createRoutes } from '../backend/routes.js';
import { createStore } from '../backend/store.js';
import { chooseSites } from '../js/trust.js';

/** `choose` picks the sites, so a test can take one offline. `now` moves the clock. */
export async function startBackend({ port = 0, origins = [], now = Date.now, choose = chooseSites, routes = {}, limits } = {}) {
  const store = createStore({ now });
  const app = createApp({
    origins, limits, now,
    routes: {
      ...createRoutes(store, { now }),
      'POST /trips/:tripId/checks': ({ params }) => {
        const choices = choose(store.getOffers());
        const total = choices.every((c) => c.site) ? choices.reduce((sum, c) => sum + c.site.quote, 0) : null;
        const { check } = store.updateTrip(params.tripId, (trip) => {
          trip.check = { checkId: `chk_${Math.random()}`, checkedAt: new Date(now()).toISOString(), total, choices };
          trip.status = 'checked';
        });
        return { status: 200, body: check };
      },
      ...routes,
    },
  }).listen(port, '127.0.0.1');
  await once(app, 'listening');
  return { address: `http://127.0.0.1:${app.address().port}`, store, stop: () => { app.closeAllConnections(); app.close(); } };
}
