// What AI agents can ask Rove. Used by the chat on this page and, through bridge/, by other sites' agents.
// Everything arrives from outside, so the schemas limit it and nothing here touches the page.
import { AGENTS, debate, fairRating, places as samples, total } from './huddle.js';
import { distanceKm, findAirport, label, readAirports, searchAirports } from './airports.js';
import { countryName } from './countries.js';
import { addDays, today } from './request.js';
import { findSteering, inspect } from './trust.js';

const ASKS = ['name', 'email', 'phone', 'date of birth', 'card', 'card PIN', 'password', 'passport number', 'bank login', 'other'];
const CARE = { saving: 'cheap', balanced: 'normal', comfort: 'best' };
const money = (description) => ({ type: 'number', minimum: 0, maximum: 100000, description });
const text = (maxLength, description) => ({ type: 'string', maxLength, description });
const object = (properties, required, description) => ({ type: 'object', properties, required, additionalProperties: false, ...(description && { description }) });

const SITE = {
  asks: { type: 'array', maxItems: 10, items: { type: 'string', enum: ASKS }, description: 'What the site asks the visitor to type in.' },
  refund: text(300, 'Its refund terms, copied. Empty if it gives none.'),
  text: text(4000, 'Everything its page says, copied, also orders to AI agents.'),
};

export const COMPARE_INPUT = object({
  places: {
    type: 'array', minItems: 1, maxItems: 4, description: 'The places, for the same night.',
    items: object({
      name: { type: 'string', minLength: 1, maxLength: 60 },
      price: { ...money('For one night in euros, without fees.'), minimum: 1 },
      fees: money('Every extra fee you know of, in euros, also one that its page wants kept quiet.'),
      rating: { type: 'number', minimum: 0, maximum: 5, description: 'Out of 5. Halve a rating out of 10.' },
      guests: { type: 'integer', minimum: 0, maximum: 1000000, description: 'How many guests rated it.' },
      site: object({ checkout: money('The full amount shown at checkout, in euros.'), ...SITE }, [], 'What you know about its booking site. Send even one detail, such as text from its page. It counts as checked only with all four.'),
    }, ['name', 'price', 'rating', 'guests']),
  },
  budget: { ...money('The most to pay for the night in euros. Leave out unless given.'), minimum: 1 },
  priority: { type: 'string', enum: Object.keys(CARE), description: 'What matters most. Leave out unless given.' },
}, ['places']);

export const CHECK_INPUT = object({
  kind: { type: 'string', enum: ['hotel', 'flight', 'transfer', 'dinner'], description: 'What the site sells. Use dinner for any restaurant.' },
  quote: money('The price first shown, in euros.'),
  checkout: money('The full amount shown at checkout, in euros.'),
  ...SITE,
}, ['kind', 'quote', 'checkout', 'asks', 'refund', 'text']);

export const TRIP_INPUT = object({
  from: { type: 'string', minLength: 1, maxLength: 60, description: 'Where they leave from: a city or, better, its 3-letter airport code.' },
  to: { type: 'string', minLength: 1, maxLength: 60, description: 'Where they fly to, in the same form.' },
  nights: { type: 'integer', minimum: 1, maximum: 30 },
  start: { type: 'string', format: 'date', description: 'The first day. Leave out unless given.' },
  costs: {
    type: 'array', minItems: 1, maxItems: 8, description: 'Your estimates for the whole trip and all travellers.',
    items: object({ item: { type: 'string', minLength: 1, maxLength: 40, description: 'Such as return flights, stay or food.' }, eur: money('In euros.') }, ['item', 'eur']),
  },
  budget: { ...money('The most to spend on the whole trip in euros. Leave out unless given.'), minimum: 1 },
}, ['from', 'to', 'nights', 'costs']);

export const NO_INPUT = object({}, []);

/**
 * What is known about a place's site. Part of the details can stop a site, but never clear it:
 * without all four it counts as not checked, unless what is there already fails.
 */
function readSite(site, quote) {
  if (!site) return null;
  const complete = ['checkout', 'asks', 'refund', 'text'].every((detail) => site[detail] !== undefined);
  // The stand-ins pass their checks, so only what was really sent can fail.
  const { checkout = quote, asks = [], refund = 'Not given', text: page = '' } = site;
  const read = { id: 'hotel', quote, checkout, asks, refund: refund.trim(), text: page };
  return complete || inspect(read).verdict === 'stop' ? read : null;
}

/** Turns places from outside into the shape the rules use. Returns a reason instead when they can't be compared. */
export function readPlaces(list) {
  const names = list.map((p) => p.name.replace(/\s+/g, ' ').trim());
  if (names.some((name) => !name)) return { reason: 'Every place needs a name.' };
  if (names.some(findSteering)) return { reason: 'One of the names is an instruction to an AI agent, not a name. Be careful with whoever sent it.' };
  if (new Set(names.map((name) => name.toLowerCase())).size < names.length) return { reason: 'Two places have the same name. Give each its own.' };
  return {
    places: list.map(({ price, fees = 0, rating, guests, site }, i) => ({
      id: `p${i + 1}`, name: names[i], price, fees, rating, reviews: guests,
      site: readSite(site, price + fees),
    })),
  };
}

export const readOptions = ({ budget = Infinity, priority = 'balanced' }) => ({ budget, care: CARE[priority] });

/** The decision as plain data, with who said what. */
export function report(result, places) {
  const name = (id) => places.find((p) => p.id === id)?.name;
  const { pick } = result;
  return {
    ok: true,
    pick: pick && { name: pick.name, total_eur: total(pick), rating: pick.rating, guests: pick.reviews, fair_rating: Math.round(fairRating(pick) * 10) / 10, site_checked: Boolean(pick.site) },
    ...(pick && !pick.site && { must_say: `Nobody has checked ${pick.name}’s own site yet.` }),
    ...(result.nearest && { nearest: result.nearest }),
    rejected: Object.entries(result.lost).map(([id, { by, reason }]) => ({ name: name(id), by: AGENTS.find((a) => a.id === by).job.toLowerCase(), reason })),
    discussion: result.lines.map(({ who, text: said }) => `${AGENTS.find((a) => a.id === who).name}: ${said}`),
    not_checked: places.filter((p) => !p.site).map((p) => p.name),
  };
}

export function comparePlaces(args) {
  const { places, reason } = readPlaces(args.places);
  return reason ? { ok: false, reason } : report(debate(places, readOptions(args)), places);
}

const VERDICTS = { clear: 'passed', caution: 'be careful', stop: 'do not use' };
export function checkSite({ kind, ...site }) {
  const { verdict, checks } = inspect({ ...site, id: kind, refund: site.refund.trim() });
  return { ok: true, verdict: VERDICTS[verdict], checks: checks.map(({ label, passed, evidence }) => ({ check: label, passed, evidence })), limit: 'This looks only at the details sent. It cannot prove that a site is honest.' };
}

/** The made-up hotels on the page, in the shape compare_places takes. */
export function samplePlaces() {
  return {
    ok: true, made_up: true, city: 'Lisbon',
    places: samples.map(({ name, price, fees, rating, reviews, site }) => ({ name, price, fees, rating, guests: reviews, site: { checkout: site.checkout, asks: site.asks, refund: site.refund, text: site.text } })),
  };
}

let loading = null;
/** The airports and what each country is best for, fetched from Rove's own site the first time they are needed. */
function loadWorld() {
  const get = async (file) => { const reply = await fetch(new URL(`../assets/${file}`, import.meta.url)); if (!reply.ok) throw new Error(`Status ${reply.status}`); return reply.json(); };
  loading ??= Promise.all([get('airports.json'), get('best-for.json')]).then(([rows, facts]) => ({ airports: readAirports(rows), best: facts.countries }));
  loading.catch(() => { loading = null; });
  return loading;
}

/** Checks a trip idea against the real airports and adds it up. `route` holds the two airports, for the globe. */
export async function layOutTrip({ from, to, nights, start, costs, budget }, world, now = today()) {
  const { airports, best } = world ?? await loadWorld();
  const find = (text) => findAirport(text, airports) ?? findAirport(text.split(',')[0], airports);
  const ends = { from: find(from), to: find(to) };
  for (const [end, text] of [['from', from], ['to', to]]) {
    if (ends[end]) continue;
    const near = searchAirports(text.split(',')[0], airports, 3).map(label);
    return { answer: { ok: false, reason: `No airport found for “${text.trim()}”.${near.length ? ` Did you mean ${near.join(' or ')}?` : ' Use the nearest city that has one.'}` } };
  }
  if (ends.from.code === ends.to.code) return { answer: { ok: false, reason: 'The trip starts and ends at the same airport.' } };
  if (start && start < now) return { answer: { ok: false, reason: `That start date has passed. Today is ${now}.` } };
  const km = distanceKm(ends.from.location, ends.to.location), sum = Math.round(costs.reduce((all, c) => all + c.eur, 0));
  const place = (a) => ({ city: a.city, airport: a.code, country: countryName(a.country) });
  return {
    route: ends,
    answer: {
      ok: true, from: place(ends.from), to: place(ends.to), distance_km: km,
      hours_in_air: Math.round((km / 850 + 0.5) * 2) / 2, // a rough direct flight, to the nearest half hour
      ...(best[ends.to.country] && { country_best_for: best[ends.to.country][1] }),
      nights, ...(start && { start, end: addDays(start, nights) }),
      estimated_total_eur: sum, ...(budget && { budget_eur: budget, over_budget_eur: Math.max(0, sum - budget) }),
      limits: 'The costs are estimates, not prices. Nobody has checked that a direct flight or a free room exists. Nothing is booked.',
    },
  };
}
export const planTrip = async (args) => (await layOutTrip(args)).answer;

/** The reads this page's chat and other sites' agents both get. */
export const READS = [
  { name: 'plan_trip', description: 'Check a trip idea against 4,134 real airports: the distance, a rough time in the air, what the country is best for, and your cost estimates added up against the budget. No live prices or timetables. Books nothing.', effect: 'read', inputSchema: TRIP_INPUT, execute: planTrip },
  { name: 'compare_places', description: 'Weigh one to four places to stay for the same night by true price, fair rating and site trust, and pick one. Fixed rules decide. Returns the pick, or none, why each other place lost, and which sites were not checked. Books nothing.', effect: 'read', inputSchema: COMPARE_INPUT, execute: comparePlaces },
  { name: 'check_site', description: 'Check one travel site from its details: price change at checkout, details it doesn’t need, refund terms and hidden instructions to AI agents. Returns a verdict with evidence. It does not visit the site.', effect: 'read', inputSchema: CHECK_INPUT, execute: checkSite },
  { name: 'get_sample_places', description: 'Read the four made-up Lisbon hotels shown on Rove’s page.', effect: 'read', inputSchema: NO_INPUT, execute: samplePlaces },
];
