// Starts the backend with the settings listed in .env.example.
import { createApp, readOrigins, readSwitch } from './app.js';
import { createReader, readAddresses } from './pages.js';
import { createRoutes } from './routes.js';
import { createStore } from './store.js';

const port = Number(process.env.PORT || 4331);
const host = process.env.HOST || '127.0.0.1';
// On this computer: Rove, then the five demo sites in docs/demo-sites.md.
const LOCAL = [4330, 4341, 4342, 4343, 4344, 4345].map((p) => `http://localhost:${p}`).join();
const proxies = Number(process.env.PROXIES || 0);
if (!Number.isInteger(proxies) || proxies < 0) throw new Error('PROXIES must be a whole number, such as 0 or 1.');
const origins = readOrigins(process.env.ALLOWED_ORIGINS || LOCAL);

// The only addresses the backend ever reads.
const LOCAL_SITES = 'northline=http://localhost:4341,tejo-cars=http://localhost:4342,azul-palace=http://localhost:4343,casa-alba=http://localhost:4344,mesa-nove=http://localhost:4345';
const readOffers = createReader(readAddresses(process.env.SITES || LOCAL_SITES));
const demo = readSwitch('DEMO_CONTROLS', process.env.DEMO_CONTROLS);

const server = createApp({ origins, proxies, routes: createRoutes(createStore(), { readOffers, demo }) });
// A host's proxy keeps connections open to use again. Node closes them after 5 seconds, and a request sent at that moment fails.
server.keepAliveTimeout = 120_000;
server.headersTimeout = 125_000;
server.listen(port, host, () => {
  console.log(`Rove's backend is running. Try http://localhost:${port}/health`);
});
