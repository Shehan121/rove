// Checks every site and picks one for each booking, with the page's own rules. No HTTP here, as in routes.js.
import { chooseSites } from '../js/trust.js';
import { moment, noTrip, wrongStep } from './replies.js';
import { secret } from './store.js';

/** A site that gave no usable answer. It is never chosen, and nothing is claimed about it. */
const unchecked = ({ siteId, id, kind, name }) => ({ site: { siteId, id, kind, name }, report: { verdict: 'unchecked', checks: [], passed: 0 } });

function refuse(trip) {
  if (!trip) return noTrip();
  return trip.booking ? wrongStep('This trip is already booked.') : null;
}

/** `readOffers` reads every site and may wait. It leaves out a site that didn't answer. */
export function createCheckRoutes(store, { now = Date.now, readOffers = store.getOffers } = {}) {
  return {
    'POST /trips/:tripId/checks': async ({ params }) => {
      const early = refuse(await store.getTrip(params.tripId));
      if (early) return early;
      const read = await readOffers();
      // The trip can have been booked or ended during that wait.
      const late = refuse(await store.getTrip(params.tripId));
      if (late) return late;

      const choices = Object.entries(store.getOffers()).map(([id, sites]) => {
        const offers = read[id] ?? [];
        const [choice] = chooseSites({ [id]: offers });
        const missing = sites.filter((site) => !offers.some((offer) => offer.siteId === site.siteId));
        return { ...choice, stopped: [...choice.stopped, ...missing.map(unchecked)] };
      });
      const total = choices.every((c) => c.site) ? choices.reduce((sum, c) => sum + c.site.quote, 0) : null;
      // The trip is read once more inside updateTrip, because it could have been booked or ended while the sites were read.
      const after = await store.updateTrip(params.tripId, (draft) => {
        if (draft.booking) return false;
        draft.check = { checkId: secret('chk'), checkedAt: moment(now()), total, choices };
        draft.status = 'checked';
      });
      if (!after) return noTrip();
      if (after.booking) return wrongStep('This trip is already booked.');
      return { status: 200, body: after.check };
    },
  };
}
