// Reads the trip form. No page code here. Dates are plain calendar days, such as 2027-01-07.
const DAY_MS = 86400000;
const toUTC = (day) => { const [y, m, d] = day.split('-').map(Number); return Date.UTC(y, m - 1, d); };
const pad = (n) => String(n).padStart(2, '0');

/** Today on the visitor's own calendar. */
export const today = (now = new Date()) => `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
export const addDays = (day, count) => new Date(toUTC(day) + count * DAY_MS).toISOString().slice(0, 10);
export const formatDay = (day) => new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(toUTC(day)).replace(',', '');

/** A real calendar day, so 2027-02-30 is refused. */
const isDay = (value) => /^\d{4}-\d{2}-\d{2}$/.test(value) && addDays(value, 0) === value;
const same = (text, { name, code }) => [name, code, `${name} (${code})`].some((known) => known.toLowerCase() === text.trim().toLowerCase());

export const LIMIT_DAYS = 330;

/** Returns the request, or one message for each field that needs a change. */
export function readRequest({ from, to, day, budget }, { trip, now }) {
  const errors = {};
  if (!from.trim()) errors.from = 'Add where you’re leaving from.';
  else if (!same(from, trip.from)) errors.from = `This demo can only book from ${trip.from.name} (${trip.from.code}).`;
  if (!to.trim()) errors.to = 'Add where you’re going.';
  else if (!same(to, trip.to)) errors.to = `This demo can only book to ${trip.to.name} (${trip.to.code}).`;

  let valid = false;
  try { valid = isDay(day); } catch { /* not a date at all */ }
  if (!valid) errors.day = 'Pick the day you arrive.';
  else if (day <= now) errors.day = 'Pick a day after today.';
  else if (day > addDays(now, LIMIT_DAYS)) errors.day = 'Pick a day in the next 11 months.';

  const amount = Number(budget);
  if (String(budget).trim() === '' || !Number.isFinite(amount) || amount < 1) errors.budget = 'Add a budget of at least €1.';

  if (Object.keys(errors).length) return { errors, request: null };
  return { errors, request: { from: trip.from.name, to: trip.to.name, day, budget: Math.floor(amount) } };
}
