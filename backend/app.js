// Reads requests and sends replies as docs/api.md describes. What each request does is in routes.js.
// Starting the server is in server.js, so tests can use any port.
import { createServer } from 'node:http';
import { createRoutes, failure } from './routes.js';
import { createStore } from './store.js';

const MOST_BYTES = 10_000; // every request in docs/api.md is far smaller

/** Reads a comma-separated list of site addresses. A wrong one stops the start, because browsers would silently block it. */
export function readOrigins(text) {
  return text.split(',').map((part) => part.trim()).filter(Boolean).map((address) => {
    if (!URL.canParse(address) || new URL(address).origin !== address) {
      throw new Error(`ALLOWED_ORIGINS: "${address}" must look like https://example.com, with no path or final slash.`);
    }
    return address;
  });
}

/** Finds the function for a request, and the values in its address. */
function findRoute(routes, method, path) {
  const parts = path.split('/');
  for (const [name, handle] of Object.entries(routes)) {
    const [wanted, pattern] = name.split(' ');
    const names = pattern.split('/');
    if (wanted !== method || names.length !== parts.length) continue;
    if (!names.every((part, i) => (part.startsWith(':') ? parts[i] : part === parts[i]))) continue;
    return { handle, params: Object.fromEntries(names.flatMap((part, i) => (part.startsWith(':') ? [[part.slice(1), parts[i]]] : []))) };
  }
  return null;
}

/** Returns { body }, which is undefined when nothing was sent, or { problem } when it can't be used. */
async function readBody(request) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size <= MOST_BYTES) chunks.push(chunk);
  }
  if (size > MOST_BYTES) return { problem: 'That request is too large.' };
  if (!size) return { body: undefined };
  try { return { body: JSON.parse(Buffer.concat(chunks).toString('utf8')) }; } catch { return { problem: 'That request isn’t valid JSON.' }; }
}

async function answer(routes, request) {
  const found = findRoute(routes, request.method, request.url.split('?')[0]);
  if (!found) return failure(404, 'not_found', 'There is nothing at this address.');
  const { body, problem } = await readBody(request);
  return problem ? failure(400, 'bad_request', problem) : found.handle({ params: found.params, body });
}

export function createApp({ origins = [], routes = createRoutes(createStore()) } = {}) {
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
      reply = await answer(routes, request);
    } catch (error) {
      console.error(error); // the details stay here and never reach the visitor
      reply = failure(500, 'server_error', 'Something went wrong. Please try again.');
    }
    response.writeHead(reply.status, { 'Content-Type': 'application/json; charset=utf-8' });
    response.end(JSON.stringify(reply.body));
  });
}
