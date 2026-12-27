import { once } from 'node:events';
import { createApp } from '../backend/app.js';
import { createRoutes } from '../backend/routes.js';
import { createStore } from '../backend/store.js';

/** The real backend on a free port. It checks the sample offers unless `readOffers` reads other ones. `now` moves the clock. After `stop`, `again` brings it back with the same trips. */
export async function startBackend({ origins = [], now = Date.now, readOffers, limits, demo } = {}) {
  const store = createStore({ now });
  const app = createApp({ origins, limits, now, routes: createRoutes(store, { now, readOffers, demo }) }).listen(0, '127.0.0.1');
  await once(app, 'listening');
  const { port } = app.address();
  return {
    address: `http://127.0.0.1:${port}`, store,
    stop: () => { app.close(); app.closeAllConnections(); },
    again: async () => { app.listen(port, '127.0.0.1'); await once(app, 'listening'); },
  };
}
