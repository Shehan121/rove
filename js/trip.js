// The sample trip and the rules that repair it. No page code here, so it can be tested alone.
// Times are minutes after midnight in Lisbon on the arrival day; 1440 and above is the next day.
const at = (h, m) => h * 60 + m;
const DAY = 1440;

export const trip = {
  from: { name: 'New York', code: 'JFK', city: 'New York', country: 'US', location: [40.64, -73.78] },
  to: { name: 'Lisbon', code: 'LIS', city: 'Lisbon', country: 'PT', location: [38.78, -9.14] },
  stops: [
    { id: 'flight', kind: 'Flight', name: 'Northline 204', time: at(18, 5) },
    { id: 'transfer', kind: 'Transfer', name: 'Tejo Cars', time: at(18, 40) },
    { id: 'hotel', kind: 'Hotel', name: 'Casa Alba', time: at(19, 15) },
    { id: 'dinner', kind: 'Dinner', name: 'Mesa Nove', time: at(20, 30) },
  ],
};

const RULES = {
  leaveAirport: 35, // landing to pickup
  drive: 35, // pickup to hotel
  settleIn: 30, // hotel to dinner
  nightRateFrom: at(21, 0),
  nightRate: 12,
  deskCloses: at(23, 0),
  lastSeating: at(22, 0),
};

const roundUp = (minutes, step) => Math.ceil(minutes / step) * step;

export function formatTime(minutes) {
  const m = ((minutes % DAY) + DAY) % DAY;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

export const isNextDay = (minutes) => minutes >= DAY;

/** Works out what a delay breaks and how to fix it. Changes nothing itself. `nightRate` is the transfer's price right now. */
export function planRepairs({ stops }, delay, { nightRate = RULES.nightRate } = {}) {
  const stop = Object.fromEntries(stops.map((s) => [s.id, s]));
  const landing = stop.flight.time + delay;
  const fixes = [];

  const earliestPickup = landing + RULES.leaveAirport;
  let pickup = stop.transfer.time;
  if (earliestPickup > pickup) {
    pickup = roundUp(earliestPickup, 5);
    const night = pickup >= RULES.nightRateFrom;
    fixes.push({ id: 'transfer', time: pickup, cost: night ? nightRate : 0, note: night ? 'New pickup, night rate' : 'New pickup, same price' });
  }

  let arrival = stop.hotel.time;
  if (pickup + RULES.drive > arrival) {
    arrival = pickup + RULES.drive;
    fixes.push({ id: 'hotel', time: arrival, cost: 0, note: arrival > RULES.deskCloses ? 'Desk closed, door code requested' : 'Room held for late arrival' });
  }

  const ready = arrival + RULES.settleIn;
  if (ready > stop.dinner.time) {
    const tonight = roundUp(ready, 15);
    const fits = tonight <= RULES.lastSeating;
    fixes.push({ id: 'dinner', time: fits ? tonight : stop.dinner.time + DAY, cost: 0, note: fits ? 'Later table tonight' : 'Same table tomorrow' });
  }

  return { delay, landing, fixes, cost: fixes.reduce((sum, f) => sum + f.cost, 0) };
}

/** Lists what differs between the plan the traveller saw and the same plan now. Approve only when this is empty. */
export function findChanges(seen, latest) {
  const ids = new Set([...seen.fixes, ...latest.fixes].map((f) => f.id));
  return [...ids].flatMap((id) => {
    const was = seen.fixes.find((f) => f.id === id);
    const now = latest.fixes.find((f) => f.id === id);
    return was?.cost === now?.cost && was?.time === now?.time ? [] : [{ id, was, now }];
  });
}
