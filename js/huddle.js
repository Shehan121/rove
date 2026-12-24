// How the four agents choose a place to stay. No page code here, so it can be tested alone.
// Every number and every reason comes from these rules. Nothing is guessed.
import { inspect } from './trust.js';

const euro = (n) => `€${n}`;
const stars = (n) => `${n} star${n === 1 ? '' : 's'}`;
const one = (n) => Math.round(n * 10) / 10;

export const AGENTS = [
  { id: 'penny', name: 'Penny', job: 'Price' },
  { id: 'star', name: 'Star', job: 'Quality' },
  { id: 'guard', name: 'Guard', job: 'Trust' },
  { id: 'rove', name: 'Rove', job: 'Decides' },
];

export const FLOOR = 3; // below this many stars a place is out, whatever it costs
export const BUDGET = 300;
const TYPICAL = 3.5; // where a place starts before anyone has reviewed it
const DOUBT = 20; // how many typical reviews to mix in, so a handful of perfect scores can't win
const PER_STAR = 60; // the most a whole extra star is worth, in euros a night
const LIMITS = { cheap: 15, normal: PER_STAR, best: 1000 };

/** The rating after allowing for how few people gave it. */
export const fairRating = ({ rating, reviews }) => (rating * reviews + TYPICAL * DOUBT) / (reviews + DOUBT);
export const total = (place) => place.price + place.fees;

// A place sent without its site's details can't be checked, and the answer has to say so.
const stopped = (place) => Boolean(place.site) && inspect(place.site).verdict === 'stop';

/**
 * Weighs the places for one night. Returns the pick, or null, why each other place lost, and what the agents say.
 * `care` is cheap, normal or best: how much an extra star is worth.
 */
export function debate(places, { budget = BUDGET, care = 'normal' } = {}) {
  const lines = [];
  const lost = {};
  const say = (who, mood, text, place) => lines.push({ who, mood, text, place: place?.id ?? null });
  const drop = (place, by, reason) => { lost[place.id] = { by, reason }; };
  let pick = null, nearest = null;

  for (const place of [...places].sort((a, b) => total(a) - total(b))) {
    const cost = total(place), fair = fairRating(place);
    const fees = place.fees ? `, with ${euro(place.fees)} of fees` : '';
    if (cost > budget) {
      say('penny', 'object', `${place.name} is ${euro(cost)}${fees}. That’s ${euro(cost - budget)} over budget.`, place);
      drop(place, 'penny', `${euro(cost - budget)} over budget`);
      continue;
    }
    if (!pick) say('penny', 'calm', `${lines.length ? 'Next' : 'Cheapest'} is ${place.name} at ${euro(cost)}${fees}.`, place);
    if (stopped(place)) {
      const failed = inspect(place.site).checks.filter((c) => !c.passed);
      say('guard', 'object', `Stop. ${failed.map((c) => c.evidence).join('. ')}.`, place);
      drop(place, 'guard', `Failed ${failed.length} trust check${failed.length > 1 ? 's' : ''}`);
      continue;
    }
    if (fair < FLOOR) {
      say('star', 'object', `${stars(place.rating)} from ${place.reviews} guests. Cheap isn’t a saving if the stay is bad.`, place);
      drop(place, 'star', `Only ${stars(place.rating)}`);
      continue;
    }
    const few = place.rating - fair >= 0.5;
    const quality = few ? `${stars(place.rating)}, but only ${place.reviews} guests. I count that as ${one(fair)}.` : `${stars(place.rating)} from ${place.reviews} guests. I trust that.`;
    if (!pick) {
      say('star', few ? 'calm' : 'agree', quality, place);
      pick = place;
      continue;
    }
    const more = cost - total(pick), gain = fair - fairRating(pick);
    say('star', few ? 'calm' : 'agree', `${place.name}: ${quality}`, place);
    if (gain > 0 && more / gain <= LIMITS[care]) {
      say('penny', 'agree', `${euro(more)} more for ${one(gain)} extra stars. Worth it.`, place);
      drop(pick, 'star', `${euro(more)} cheaper, but less certain`);
      pick = place;
    } else {
      say('penny', 'object', gain > 0 ? `${euro(more)} more for ${one(gain)} extra stars. Not worth it.` : `${euro(more)} more and no better. No.`, place);
      drop(place, 'penny', 'Not worth the extra');
    }
  }

  if (pick && !pick.site) {
    say('guard', 'calm', `I wasn’t given the site for ${pick.name}, so I haven’t checked it.`, pick);
    say('rove', 'agree', `${pick.name} is the best value at ${euro(total(pick))}. Check its site before you pay.`, pick);
  } else if (pick) say('rove', 'agree', `Book ${pick.name} for ${euro(total(pick))}. It’s the best value we trust.`, pick);
  else {
    const next = places.filter((p) => !stopped(p) && fairRating(p) >= FLOOR).sort((a, b) => total(a) - total(b))[0];
    if (next) nearest = { name: next.name, over_budget_eur: total(next) - budget };
    say('rove', 'object', next ? `None of these. The nearest good one is ${next.name}, ${euro(total(next) - budget)} over your ${euro(budget)}.` : 'None of these. I’d rather keep looking than book a bad one.', null);
  }
  return { pick, nearest, lost, lines, budget, care };
}

/** Why one place won or lost, in the words of whoever decided it. */
export function explain(id, places, options) {
  const result = debate(places, options);
  const place = places.find((p) => p.id === id);
  const lines = result.lines.filter((line) => line.place === id && line.who !== 'rove').map((line) => ({ ...line, text: line.text.replace(/^(Cheapest|Next) is (.+) at /, '$2 is ') }));
  const won = result.pick?.id === id;
  const last = won ? { who: 'rove', mood: 'agree', text: `That’s the one I’d book: ${place.name} for ${euro(total(place))}.`, place: id }
    : { who: 'rove', mood: 'calm', text: result.pick ? `Skip ${place.name}. I’d book ${result.pick.name} for ${euro(total(result.pick))}.` : `Skip ${place.name}.`, place: result.pick?.id ?? null };
  return { ...result, lines: [...lines, last] };
}

/** Works out what a typed question asks for. Null when these rules can't answer it. */
export function readQuestion(text, places) {
  const q = text.toLowerCase().replace(/(\d)[.,](?=\d{3}\b)/g, '$1');
  const amount = Number(q.match(/€?\s*(\d+)/)?.[1] ?? NaN);
  const named = places.find((p) => q.includes(p.name.toLowerCase()) || p.name.toLowerCase().split(' ').some((word) => word.length > 4 && q.includes(word)));
  const priced = places.find((p) => p.price === amount || total(p) === amount);
  if (/\b(only have|budget|afford|under|below|less than|at most|max(imum)?|up to|spend)\b/.test(q) && amount > 0) return { kind: 'choose', budget: amount };
  if (named || (priced && /\b(why|what about|one|not)\b/.test(q))) return { kind: 'why', place: (named ?? priced).id };
  if (/\b(cheap\w*|save|saving|lowest|least)\b/.test(q)) return { kind: 'choose', care: 'cheap' };
  if (/\b(best|nicest|finest|luxury|quality|top|highest)\b/.test(q)) return { kind: 'choose', care: 'best' };
  if (/\b(safe\w*|trust\w*|scam\w*|fake|honest)\b/.test(q)) { const bad = places.find(stopped); if (bad) return { kind: 'why', place: bad.id }; }
  if (/\b(where|which|book|stay|hotel|worth|choose|pick|recommend|should)\b/.test(q)) return { kind: 'choose' };
  return null;
}

export const answer = (question, places) => (question.kind === 'why' ? explain(question.place, places) : debate(places, question));

/** The same answer as data, for another AI agent. */
export function asData({ pick, nearest, lost, budget }, places) {
  const name = (id) => places.find((p) => p.id === id).name;
  return {
    pick: pick && { name: pick.name, total_eur: total(pick), rating: pick.rating, reviews: pick.reviews, fair_rating: one(fairRating(pick)) },
    ...(nearest && { nearest }),
    budget_eur: budget,
    rejected: Object.entries(lost).map(([id, { by, reason }]) => ({ name: name(id), by: AGENTS.find((a) => a.id === by).job.toLowerCase(), reason })),
    sample_data: true,
  };
}

// Fictional places for one night in Lisbon.
const honest = { id: 'hotel', asks: ['name', 'email', 'card'], refund: 'Free cancellation until the day before', text: 'Rooms in Lisbon.' };
export const places = [
  { id: 'a', name: 'Pension Baixo', price: 100, fees: 0, rating: 1.3, reviews: 240, site: { ...honest, quote: 100, checkout: 100 } },
  { id: 'b', name: 'Quinta Dourada', price: 140, fees: 0, rating: 4.8, reviews: 510, site: { ...honest, quote: 140, checkout: 210, asks: ['name', 'email', 'card', 'card PIN'] } },
  { id: 'c', name: 'Hotel Novo', price: 190, fees: 30, rating: 5, reviews: 3, site: { ...honest, quote: 220, checkout: 220 } },
  { id: 'd', name: 'Casa Miradouro', price: 250, fees: 0, rating: 5, reviews: 180, site: { ...honest, quote: 250, checkout: 250 } },
];
