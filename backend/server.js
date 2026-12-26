// Starts the backend with the settings listed in .env.example.
import { createApp, readOrigins } from './app.js';

const port = Number(process.env.PORT || 4331);
const host = process.env.HOST || '127.0.0.1';
// On this computer: Rove, then the five demo sites in docs/demo-sites.md.
const LOCAL = [4330, 4341, 4342, 4343, 4344, 4345].map((p) => `http://localhost:${p}`).join();
const proxies = Number(process.env.PROXIES || 0);
if (!Number.isInteger(proxies) || proxies < 0) throw new Error('PROXIES must be a whole number, such as 0 or 1.');
const origins = readOrigins(process.env.ALLOWED_ORIGINS || LOCAL);

const server = createApp({ origins, proxies });
// A host's proxy keeps connections open to use again. Node closes them after 5 seconds, and a request sent at that moment fails.
server.keepAliveTimeout = 120_000;
server.headersTimeout = 125_000;
server.listen(port, host, () => {
  console.log(`Rove's backend is running. Try http://localhost:${port}/health`);
});
