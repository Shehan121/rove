// What Northline shares with visitors' AI agents. Facts only: no page code, nothing about a visitor, and nothing is booked.
export const FLIGHT = {
  fictional_demo: true, name: 'Northline 204', from: 'New York (JFK)', to: 'Lisbon (LIS)',
  price_eur: 412, planned_arrival: '18:05', runs: 'every day',
  about: 'Direct from New York to Lisbon. One cabin bag included.',
  refund: 'Full refund within 24 hours', asks_for: ['name', 'email', 'date of birth', 'card'],
};

export const READS = [
  {
    name: 'get_flight',
    description: 'Returns the flight, its price in euros for one person one way, the planned arrival time in Lisbon, refund terms and the details asked for when booking. Does not know about delays and books nothing.',
    effect: 'read',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    execute: () => ({ ok: true, ...FLIGHT }),
  },
];
