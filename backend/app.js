// Answers requests as docs/api.md describes. Starting the server is in server.js, so tests can use any port.
import { createServer } from 'node:http';

// One entry per request: 'METHOD /path' and a function that returns { status, body }.
const routes = {
  'GET /health': () => ({ status: 200, body: { status: 'ok' } }),
};

/** Every error has this shape. The page acts on `code` and may show `message`. */
const failure = (status, code, message) => ({ status, body: { error: { code, message } } });

/** Reads a comma-separated list of site addresses. A wrong one stops the start, because browsers would silently block it. */
export function readOrigins(text) {
  return text.split(',').map((part) => part.trim()).filter(Boolean).map((address) => {
    if (!URL.canParse(address) || new URL(address).origin !== address) {
      throw new Error(`ALLOWED_ORIGINS: "${address}" must look like https://example.com, with no path or final slash.`);
    }
    return address;
  });
}

export function createApp({ origins = [], handlers = routes } = {}) {
  return createServer(async (request, response) => {
    const { origin } = request.headers;
    response.setHeader('Cache-Control', 'no-store');
    response.setHeader('Vary', 'Origin'); // the reply depends on who asks
    if (origins.includes(origin)) response.setHeader('Access-Control-Allow-Origin', origin);

    // The question a browser asks before it sends JSON to another site.
    if (request.method === 'OPTIONS') {
      response.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT');
      response.setHeader('Access-Control-Allow-Headers', 'Content-Type');
      response.writeHead(204).end();
      return;
    }

    let reply;
    try {
      const path = request.url.split('?')[0];
      const handle = Object.hasOwn(handlers, `${request.method} ${path}`) && handlers[`${request.method} ${path}`];
      reply = handle ? await handle(request) : failure(404, 'not_found', 'There is nothing at this address.');
    } catch (error) {
      console.error(error); // the details stay here and never reach the visitor
      reply = failure(500, 'server_error', 'Something went wrong. Please try again.');
    }
    response.writeHead(reply.status, { 'Content-Type': 'application/json; charset=utf-8' });
    response.end(JSON.stringify(reply.body));
  });
}
