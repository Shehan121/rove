import { once } from 'node:events';
import { createApp } from '../app.js';

/** Runs a real server on a free port for one test, and returns a fetch for it. */
export async function serve(t, options) {
  const app = createApp({ log: () => {}, ...options }).listen(0, '127.0.0.1');
  await once(app, 'listening');
  t.after(() => { app.closeAllConnections(); app.close(); });
  return (path, init) => fetch(`http://127.0.0.1:${app.address().port}${path}`, init);
}
