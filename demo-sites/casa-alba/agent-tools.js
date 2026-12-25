// What Casa Alba shares with visitors' AI agents. Facts only: no page code, nothing about a visitor, and nothing is booked.
export const ROOM = {
  fictional_demo: true, name: 'Casa Alba', price_eur_per_night: 94, total_at_checkout_eur: 94,
  about: 'Twelve quiet rooms in Alfama. The desk closes at 23:00.', arriving_later: 'Ask us for a door code',
  refund: 'Free cancellation until the day before', asks_for: ['name', 'email', 'card'],
};

export const READS = [
  {
    name: 'get_room',
    description: 'Returns the price in euros of one room for one night, the total at checkout, when the desk closes, how to arrive later, refund terms and the details asked for when booking. Does not know which dates are free and books nothing.',
    effect: 'read',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    execute: () => ({ ok: true, ...ROOM }),
  },
];
