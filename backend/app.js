// Reads requests and sends replies as docs/api.md describes. What each request does is in routes.js.
// Starting the server is in server.js, so tests can use any port.
import { createServer } from 'node:http';
import { createLimit, readVisitor } from './limits.js';
import { createRoutes, failure } from './routes.js';
import { createStore } from './store.js';

const MOST_BYTES = 10_000; // every request in docs/api.md is far smaller
const LIMITS = { requests: 120, trips: 10 }; // for each visitor, a minute

/** Reads a comma-separated list of site addresses. A wrong one stops the start, because browsers would silently block it. */
export function readOrigins(text) {
  return text.split(',').map((part) => part.trim()).filter(Boolean).map((address) => {
    if (!URL.canParse(address) || new URL(address).origin !== address) {
      throw new Error(`ALLOWED_ORIGINS: "${address}" must look like https://example.com, with no path or final slash.`);
    }
    return address;
  });
}

/** Every fixed word in the routes. Anything else in an address may be a secret, so the log never shows it. */
const wordsIn = (routes) => new Set(Object.keys(routes).flatMap((name) => name.split(' ')[1].split('/')).filter((part) => part && !part.startsWith(':')));

/** The address with every tripId, flightRef and other value taken out, so a log line can never open a trip. */
const safePath = (path, words) => path.split('?')[0].split('/').map((part) => (!part || words.has(part) ? part : ':x')).join('/');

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

/** `proxies` is how many of the host's own proxies stand in front of the server. */
export function createApp({ origins = [], routes = createRoutes(createStore()), proxies = 0, limits = {}, now, log = console.log } = {}) {
  const { requests, trips } = { ...LIMITS, ...limits };
  const [countRequest, countTrip] = [requests, trips].map((most) => createLimit(most, { now }));

  /** Why this request isn't answered at all, or null. The host asks for /health all the time, so it is never limited. */
  function turnAway(request) {
    const { origin } = request.headers;
    // Without this the browser would hide the reply, but the request would still have done its work.
    if (origin !== undefined && !origins.includes(origin)) return failure(403, 'forbidden', 'This site may not use Rove’s backend.');
    const path = request.url.split('?')[0];
    if (path === '/health') return null;
    const who = readVisitor(request, proxies);
    const wait = countRequest(who) || (request.method === 'POST' && path === '/trips' ? countTrip(who) : 0);
    return wait ? failure(429, 'too_many_requests', 'That was a lot at once. Please wait a moment.', { retryAfter: wait }) : null;
  }

  const words = wordsIn(routes);

  // One line per request, so a slow or failing one can be found. Never the visitor, what they sent, or anything from their address.
  function note(request, status, started) {
    const path = safePath(request.url, words);
    if (path !== '/health') log(`${request.method} ${path} ${status} ${Math.round(performance.now() - started)}ms`);
  }

  return createServer(async (request, response) => {
    const started = performance.now();
    const { origin } = request.headers;
    response.setHeader('Cache-Control', 'no-store');
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('Vary', 'Origin'); // the reply depends on who asks
    if (origins.includes(origin)) response.setHeader('Access-Control-Allow-Origin', origin);

    // The question a browser asks before it sends JSON to another site.
    if (request.method === 'OPTIONS') {
      response.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT');
      response.setHeader('Access-Control-Allow-Headers', 'Content-Type');
      response.setHeader('Access-Control-Max-Age', '7200'); // the browser remembers the answer for two hours
      response.writeHead(204).end();
      note(request, 204, started);
      return;
    }

    let reply;
    try {
      reply = turnAway(request) ?? await answer(routes, request);
    } catch (error) {
      console.error(error); // the details stay here and never reach the visitor
      reply = failure(500, 'server_error', 'Something went wrong. Please try again.');
    }
    response.writeHead(reply.status, { 'Content-Type': 'application/json; charset=utf-8' });
    response.end(JSON.stringify(reply.body));
    note(request, reply.status, started);
  });
}
