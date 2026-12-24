// The arrival time in words. No page code here, so it can be tested alone.
const DAY = 1440;
const PLANNED = { scheduled: 1085, landing: 1085, delay: 0 }; // 18:05 in Lisbon
const isMinutes = (n) => Number.isInteger(n) && n >= 0;

/** Minutes after midnight in Lisbon, as docs/api.md sends them. */
export const formatTime = (m) => `${String(Math.floor((m % DAY) / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

export const isFlight = (f) => Boolean(f) && [f.scheduled, f.landing, f.delay].every(isMinutes);

export function describe(flight) {
  const { scheduled, landing, delay } = flight ?? PLANNED;
  const hours = Math.floor(delay / 60), minutes = delay % 60;
  const late = [hours && `${hours} ${hours === 1 ? 'hour' : 'hours'}`, minutes && `${minutes} minutes`].filter(Boolean).join(' ');
  return {
    planned: delay ? formatTime(scheduled) : '',
    landing: formatTime(landing),
    nextDay: landing >= DAY ? 'the next day' : '',
    status: !flight ? 'Planned time.' : delay ? `Delayed by ${late}.` : 'On time.',
  };
}

/** Returns a function that asks again. A reply that arrives after a newer one is ignored, and a failed one changes nothing. */
export function createWatch({ get, show }) {
  let sent = 0, shown = 0;
  return async () => {
    const mine = ++sent;
    const flight = await get();
    if (mine < shown || !isFlight(flight)) return;
    shown = mine;
    show(flight);
  };
}
