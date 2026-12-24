// Starts the backend with the settings listed in .env.example.
import { createApp, readOrigins } from './app.js';

const port = Number(process.env.PORT || 4331);
const host = process.env.HOST || '127.0.0.1';
const origins = readOrigins(process.env.ALLOWED_ORIGINS || 'http://localhost:4330');

createApp({ origins }).listen(port, host, () => {
  console.log(`Rove's backend is running. Try http://localhost:${port}/health`);
});
