// One trip from the form to the last approval. It runs on the backend, or completely on the sample data. No page code here.
// Both kinds have the same functions and send back what docs/api.md describes, so the page never has to ask which one it has.
import { findChanges, planRepairs, trip } from './trip.js';
import { chooseSites, offers } from './trust.js';

const LOCAL = ['localhost', '127.0.0.1'];

/** The backend's address: the one in the page, or this computer's when a developer adds ?backend to a local address. */
export const backendFor = ({ hostname, search }, address) => address || (LOCAL.includes(hostname) && new URLSearchParams(search).has('backend') ? 'http://localhost:4331' : '');

/** Asks a sleeping backend to start while the visitor fills in the form. The answer doesn't matter, so nobody waits for it. */
export function wake(backend, get = fetch) {
  if (backend) get(`${backend}/health`, { credentials: 'omit' }).catch(() => {});
}

/** Something the visitor has to know about. `code` is from docs/api.md, or `offline` when there was no usable reply. */
export class Problem extends Error {
  constructor({ code = 'offline', message = 'Rove’s backend didn’t answer.', ...rest } = {}) {
    super(message);
    Object.assign(this, rest, { code });
  }
}

const total = (choices) => (choices.every((c) => c.site) ? choices.reduce((sum, c) => sum + c.site.quote, 0) : null);

/** A trip on made-up data, for when there is no backend. It answers at once. */
export function sampleJourney(request) {
  let checked = null, late = 0, nightRate;
  const work = () => planRepairs(trip, late, { nightRate });
  return {
    sample: true, demo: true, request, stops: trip.stops, // the sample data is itself a demo
    offers: async () => offers,
    check: async () => { const choices = chooseSites(offers); checked = { choices, total: total(choices) }; return checked; },
    book: async () => ({ status: 'booked', total: checked.total }),
    delay: async (minutes) => { late = minutes; return { landing: trip.stops[0].time + minutes, delay: minutes }; },
    plan: async () => work(),
    raise: async (rate) => { nightRate = rate; },
    approve: async (plan) => {
      const latest = work(), changes = findChanges(plan, latest);
      if (changes.length) throw new Problem({ code: 'plan_changed', message: 'The plan changed, so nothing was approved.', changes, plan: latest });
      return { status: 'repaired' };
    },
  };
}

/** Returns a function that asks the backend and gives its reply, or throws a Problem. */
function connect(backend, { get = fetch, wait = 10_000 } = {}) {
  const once = async (method, path, body) => {
    let reply, json;
    try {
      reply = await get(backend + path, {
        method, credentials: 'omit', signal: AbortSignal.timeout(wait),
        ...(body && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
      });
      json = await reply.json();
    } catch { throw new Problem(); } // no reply, too slow, or not from the backend at all
    if (reply.ok) return json;
    throw new Problem(json?.error);
  };
  // Every request is safe to send again, so one lost reply is asked for once more.
  return (method, path, body) => once(method, path, body).catch((problem) => {
    if (problem.code !== 'offline' || path === '/trips') throw problem;
    return once(method, path, body);
  });
}

/** A trip on the backend. */
async function liveJourney(request, ask) {
  const { tripId, stops, request: accepted, demo } = await ask('POST', '/trips', request);
  const send = (method, path, body) => ask(method, `/trips/${tripId}${path}`, body);
  return {
    sample: false, demo: demo !== false, request: accepted, stops,
    offers: async () => (await ask('GET', '/offers')).offers,
    check: () => send('POST', '/checks'),
    book: ({ checkId, total: expectedTotal }) => send('POST', '/bookings', { checkId, expectedTotal }),
    delay: (delay) => send('PUT', '/delay', { delay }),
    plan: () => send('POST', '/plans'),
    raise: (nightRate) => send('PUT', '/night-rate', { nightRate }),
    approve: ({ planId, cost: expectedCost }) => send('POST', `/plans/${planId}/approval`, { expectedCost }),
  };
}

/** Starts a trip. Only here may the sample data step in: a trip that has started stays where it is. */
export async function startJourney(request, backend, options) {
  if (!backend) return sampleJourney(request);
  try {
    return await liveJourney(request, connect(backend, options));
  } catch (problem) {
    if (!['offline', 'server_error'].includes(problem.code)) throw problem;
    return { ...sampleJourney(request), instead: true };
  }
}
