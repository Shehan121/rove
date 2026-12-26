import { once } from 'node:events';
import { createApp } from '../backend/app.js';
import { createRoutes } from '../backend/routes.js';
import { createStore } from '../backend/store.js';

/** The real backend on a free port. It checks the sample offers unless `readOffers` reads other ones. `now` moves the clock. */
export async function startBackend({ origins = [], now = Date.now, readOffers, limits, log = () => {} } = {}) {
  const store = createStore({ now });
  const app = createApp({ origins, limits, now, log, routes: createRoutes(store, { now, readOffers }) }).listen(0, '127.0.0.1');
  await once(app, 'listening');
  return { address: `http://127.0.0.1:${app.address().port}`, store, stop: () => { app.closeAllConnections(); app.close(); } };
}
