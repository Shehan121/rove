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

/** A trip on made-up data, for when there is no backend. It answers at once. `kept` is what `saved` gave before a refresh. */
export function sampleJourney(request, kept = {}) {
  const so = { check: false, booked: false, delay: null, nightRate: undefined, plan: null, repaired: false, ...kept }; // what has happened so far
  const choose = () => { const choices = chooseSites(offers); return { choices, total: total(choices) }; };
  const work = () => planRepairs(trip, so.delay ?? 0, { nightRate: so.nightRate });
  return {
    sample: true, demo: true, request, stops: trip.stops, // the sample data is itself a demo
    offers: async () => offers,
    check: async () => { so.check = true; return choose(); },
    book: async () => { so.booked = true; return { status: 'booked', total: choose().total }; },
    delay: async (minutes) => { Object.assign(so, { delay: minutes, plan: null }); return { landing: trip.stops[0].time + minutes, delay: minutes }; },
    plan: async () => { so.plan = work(); return so.plan; },
    raise: async (rate) => { so.nightRate = rate; },
    approve: async (plan) => {
      const latest = work(), changes = findChanges(plan, latest);
      if (changes.length) { so.plan = latest; throw new Problem({ code: 'plan_changed', message: 'The plan changed, so nothing was approved.', changes, plan: latest }); }
      so.repaired = true;
      return { status: 'repaired' };
    },
    saved: () => ({ request, sample: { ...so } }),
    soFar: () => ({ check: so.check ? choose() : null, booked: so.booked, delay: so.delay, plan: so.plan, repaired: so.repaired }),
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

/** A trip on the backend. `trip` is its reply from starting the trip, or from asking for it again after a refresh. */
function liveJourney({ tripId, stops, request, demo, check, booking, delay, plan, receipt }, ask) {
  const send = (method, path, body) => ask(method, `/trips/${tripId}${path}`, body);
  return {
    sample: false, demo: demo !== false, request, stops,
    offers: async () => (await ask('GET', '/offers')).offers,
    check: () => send('POST', '/checks'),
    book: ({ checkId, total: expectedTotal }) => send('POST', '/bookings', { checkId, expectedTotal }),
    delay: (minutes) => send('PUT', '/delay', { delay: minutes }),
    plan: () => send('POST', '/plans'),
    raise: (nightRate) => send('PUT', '/night-rate', { nightRate }),
    approve: ({ planId, cost: expectedCost }) => send('POST', `/plans/${planId}/approval`, { expectedCost }),
    saved: () => ({ tripId }),
    // An approved plan is read from its receipt, which is what really changed.
    soFar: () => ({
      check: check ?? null, booked: Boolean(booking), delay: delay || null, repaired: Boolean(receipt),
      plan: receipt ? { landing: receipt.landing, cost: receipt.extra, fixes: receipt.changed.map(({ id, now, cost, note }) => ({ id, time: now, cost, note })) } : plan ?? null,
    }),
  };
}

/** Marks a trip on sample data that stands in for a backend that didn't answer, also after a refresh. */
const insteadOf = (journey) => ({ ...journey, instead: true, saved: () => ({ ...journey.saved(), instead: true }) });

/** Starts a trip. Only here may the sample data step in: a trip that has started stays where it is. */
export async function startJourney(request, backend, options) {
  if (!backend) return sampleJourney(request);
  try {
    const ask = connect(backend, options);
    return liveJourney(await ask('POST', '/trips', request), ask);
  } catch (problem) {
    if (!['offline', 'server_error'].includes(problem.code)) throw problem;
    return insteadOf(sampleJourney(request));
  }
}

/** Opens the trip that `saved` described before a refresh. Returns null when it can't be continued, so the page shows the form. */
export async function resumeJourney(saved, backend, options) {
  if (saved?.sample && saved.request) {
    const journey = sampleJourney(saved.request, saved.sample);
    return saved.instead ? insteadOf(journey) : journey;
  }
  if (!backend || !/^trp_\w+$/.test(saved?.tripId)) return null;
  const ask = connect(backend, options);
  try {
    return liveJourney(await ask('GET', `/trips/${saved.tripId}`), ask);
  } catch (problem) {
    if (problem.code === 'not_found') return null; // a day has passed, or the backend was started again
    throw problem;
  }
}
