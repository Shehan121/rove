// What Tejo Cars shares with visitors' AI agents. Facts only: no page code, nothing about a visitor, and nothing is booked.
export const DAY_PRICE = 28;
export const NIGHT_PRICE = 40;

/** Night is from 21:00 to 06:00. */
export function priceAt(pickup) {
  const [, hour] = /^([01]\d|2[0-3]):[0-5]\d$/.exec(pickup) ?? [];
  if (!hour) return { ok: false, field: 'pickup', reason: 'Send the pickup time as HH:MM, such as 18:40.' };
  const night = Number(hour) >= 21 || Number(hour) < 6;
  return {
    ok: true, fictional_demo: true, name: 'Tejo Cars', pickup, price_eur: night ? NIGHT_PRICE : DAY_PRICE, night_rate: night,
    about: 'Your driver waits in the arrivals hall. Night rates apply from 21:00.',
    refund_terms: '', asks_for: ['name', 'phone', 'card'],
  };
}

export const READS = [
  {
    name: 'get_transfer',
    description: 'Returns the price in euros of a ride from Lisbon airport to a hotel at one pickup time, whether it is the night rate, refund terms and the details asked for when booking. Books nothing.',
    effect: 'read',
    inputSchema: { type: 'object', properties: { pickup: { type: 'string', maxLength: 5, description: 'The pickup time in Lisbon as HH:MM, such as 18:40.' } }, required: ['pickup'], additionalProperties: false },
    execute: ({ pickup }) => priceAt(pickup),
  },
];
