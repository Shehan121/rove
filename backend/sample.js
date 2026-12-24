// The demo's starting point. The sites and the schedule come from js/, so the page and the backend can't drift apart.
import { offers as siteOffers } from '../js/trust.js';
import { trip } from '../js/trip.js';

// Both hotels share the id `hotel`, so each site also needs a name of its own.
const SITE_IDS = {
  'Northline 204': 'northline',
  'Tejo Cars': 'tejo-cars',
  'Azul Palace': 'azul-palace',
  'Casa Alba': 'casa-alba',
  'Mesa Nove': 'mesa-nove',
};

export const offers = Object.fromEntries(Object.entries(siteOffers).map(([id, list]) => [
  id, list.map((offer) => ({ siteId: SITE_IDS[offer.name], ...offer })),
]));
export const stops = trip.stops;
export const route = { from: trip.from, to: trip.to };
