// Starts the backend with the settings listed in .env.example.
import { createApp, readOrigins } from './app.js';

const port = Number(process.env.PORT || 4331);
const host = process.env.HOST || '127.0.0.1';
// On this computer: Rove, then the five demo sites in docs/demo-sites.md.
const LOCAL = [4330, 4341, 4342, 4343, 4344, 4345].map((p) => `http://localhost:${p}`).join();
const origins = readOrigins(process.env.ALLOWED_ORIGINS || LOCAL);

createApp({ origins }).listen(port, host, () => {
  console.log(`Rove's backend is running. Try http://localhost:${port}/health`);
});
